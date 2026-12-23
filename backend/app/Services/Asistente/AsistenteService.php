<?php

namespace App\Services\Asistente;

use App\Models\Usuario;
use App\Policies\Api\ResourcePolicy;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Asistente virtual de consultas con un modelo local pequeño (Ollama, en CPU).
 *
 * Flujo pensado para un modelo pequeño:
 * 0) Preguntas comunes: EnrutadorReglas las reconoce sin usar el modelo (respuesta casi inmediata).
 * 1) Las demás van al enrutador: el modelo responde SOLO con JSON (formato forzado por Ollama) eligiendo una consulta de una
 *    lista cerrada —las permitidas para el rol— y sus argumentos. No escribe SQL ni puede inventar consultas.
 * 2) El backend ejecuta la consulta con el alcance del usuario (ResourcePolicy).
 * 3) La respuesta es un resumen calculado con los datos exactos y la tabla se devuelve aparte. El modelo
 *    no redacta cifras: así no puede equivocarse con los datos y se ahorra una segunda llamada (más rápido).
 */
class AsistenteService
{
    public const ROLES = ['administrador', 'docente', 'secretaria'];

    private const NINGUNA = 'ninguna';

    private const HISTORIAL_PARA_MODELO = 6;

    public function __construct(
        private HerramientasAsistente $herramientas,
        private EnrutadorReglas $reglas,
        private ResourcePolicy $politica,
        private GuiaSistema $guia,
    ) {}

    public function disponible(): bool
    {
        try {
            $modelos = Http::timeout(3)->get($this->url('/api/tags'))->throw()->json('models', []);
        } catch (ConnectionException|RequestException) {
            return false;
        }
        $modelo = config('services.ollama.model');

        return collect($modelos)->contains(fn ($m) => ($m['name'] ?? '') === $modelo || ($m['model'] ?? '') === $modelo);
    }

    /**
     * @param  array<int, array{rol: string, contenido: string}>  $historial  Mensajes previos y la pregunta actual (al final).
     * @param  bool  $esperar  false: si hace falta el modelo (tarda), devuelve enseguida un aviso con `pendiente` en true y el
     *                         apartado donde revisarlo mientras tanto; el chat repite la pregunta con true.
     * @return array{respuesta: string, resultados: array<int, array>, enlaces: array<int, array>, pendiente: bool}
     */
    public function responder(Usuario $usuario, array $historial, bool $esperar = true): array
    {
        $herramientas = $this->herramientas->disponibles($usuario);
        $decision = $this->decidir($usuario, $historial, $herramientas, $esperar);
        if ($decision === null) {
            return $this->avisoDeEspera($usuario, $historial);
        }

        return $this->ejecutar($usuario, $decision, $herramientas) + ['enlaces' => $decision['enlaces'] ?? [], 'pendiente' => false];
    }

    private function avisoDeEspera(Usuario $usuario, array $historial): array
    {
        $pregunta = $this->reglas->normalizar((string) end($historial)['contenido']);
        $enlaces = $this->guia->apartadoRelacionado($this->politica->rol($usuario), $pregunta);

        return [
            'respuesta' => 'Esta consulta puede tardar unos segundos. '.($enlaces
                ? "Si lo prefiere, mientras tanto puede revisar el apartado {$enlaces[0]['etiqueta']}; le mostraré aquí la respuesta cuando termine."
                : 'Puede seguir usando el sistema; le mostraré aquí la respuesta cuando termine.'),
            'resultados' => [],
            'enlaces' => $enlaces,
            'pendiente' => true,
        ];
    }

    private function ejecutar(Usuario $usuario, array $decision, array $herramientas): array
    {
        $nombre = $decision['herramienta'];

        if ($nombre !== self::NINGUNA && ! isset($herramientas[$nombre])) {
            return ['respuesta' => 'Esa consulta no está disponible para su rol.', 'resultados' => []];
        }
        if ($nombre === self::NINGUNA) {
            $texto = $this->limpiar((string) ($decision['respuesta'] ?? ''));

            return ['respuesta' => $texto !== '' ? $texto : $this->ayuda($herramientas), 'resultados' => []];
        }

        $resultado = $this->herramientas->ejecutar($usuario, $nombre, $decision['argumentos']);
        Log::debug('Asistente: consulta.', ['usuario' => $usuario->id, 'origen' => $decision['origen'], 'herramienta' => $nombre]);
        $respuesta = $resultado['nota'] ?? 'No encontré información con esos criterios.';

        return ['respuesta' => $respuesta, 'resultados' => $resultado['filas'] === [] ? [] : [$resultado]];
    }

    /**
     * Decide qué consulta ejecutar: {herramienta, argumentos, respuesta, origen}.
     * Con $usarModelo en false devuelve null si ni las reglas ni la caché la resuelven.
     * Orden: reglas (instantáneo) → decisión ya tomada para la misma pregunta → modelo (validado).
     *
     * @param  array<int, array{rol: string, contenido: string}>  $historial
     */
    public function decidir(Usuario $usuario, array $historial, ?array $herramientas = null, bool $usarModelo = true): ?array
    {
        $herramientas ??= $this->herramientas->disponibles($usuario);
        $historial = array_slice($historial, -self::HISTORIAL_PARA_MODELO);

        $decision = $this->reglas->decidir($usuario, $historial);
        if ($decision !== null) {
            return $decision + ['origen' => 'reglas'];
        }

        $pregunta = $this->reglas->normalizar((string) end($historial)['contenido']);
        $independiente = ! $this->reglas->dependeDelContexto($pregunta, true);
        $clave = 'asistente:decision:'.md5(implode('|', [config('services.ollama.model'), $usuario->id,
            $this->reglas->hoy()->toDateString(), implode(',', array_keys($herramientas)), end($historial)['contenido']]));
        if ($independiente && ($guardada = Cache::get($clave)) !== null) {
            return $guardada + ['origen' => 'cache'];
        }

        if (! $usarModelo) {
            return null;
        }

        $propuesta = $this->elegir($usuario, $herramientas, $historial);
        $herramienta = is_string($propuesta['herramienta'] ?? null) ? $propuesta['herramienta'] : self::NINGUNA;
        $decision = [
            'herramienta' => $herramienta,
            'argumentos' => $this->validarArgumentos($usuario, is_array($propuesta['argumentos'] ?? null) ? $propuesta['argumentos'] : [], $historial,
                $herramientas[$herramienta]['parametros'] ?? []),
            'respuesta' => '',
        ];
        if ($herramienta === self::NINGUNA) {
            $decision = ['herramienta' => self::NINGUNA, 'argumentos' => []] + $this->conversar($usuario, $historial);
        }
        if ($independiente) {
            Cache::put($clave, $decision, now()->addDay());
        }

        return $decision + ['origen' => 'modelo'];
    }

    /**
     * Los modelos pequeños a veces inventan o rellenan argumentos. Solo se aceptan datos que el usuario escribió:
     * grado, sección, día, asignatura, fechas y opciones se vuelven a extraer del texto con las reglas; los nombres
     * se conservan si aparecen en la conversación.
     */
    private function validarArgumentos(Usuario $usuario, array $argumentos, array $historial, array $parametros): array
    {
        $original = (string) end($historial)['contenido'];
        $ultima = $this->reglas->normalizar($original);
        $conversacion = $this->reglas->normalizar(implode(' ', array_column($historial, 'contenido')));
        $esDocente = $this->politica->rol($usuario) === 'docente';
        $fechas = $this->reglas->fechas($ultima);
        // Un nombre se acepta solo si el usuario lo escribió y corresponde a un estudiante o docente que puede ver
        // (así se descartan "3ro", "quinto A", "mis estudiantes" o una asignatura propuestos como nombre).
        $nombre = fn ($valor) => is_string($valor) && $this->mencionado($valor, $conversacion) !== null
            && ($this->reglas->estudianteExiste($usuario, $valor) || $this->reglas->docenteExiste($usuario, $valor)) ? $valor : null;

        $validos = [];
        // Se revisan los argumentos propuestos y también los que la consulta admite aunque el modelo los omitiera.
        foreach (array_keys($parametros) as $clave) {
            $valor = $argumentos[$clave] ?? null;
            $validos[$clave] = match ($clave) {
                'grado' => $this->reglas->grado($ultima),
                'seccion' => $this->reglas->seccion($original, $ultima),
                'dia' => $this->reglas->dia($ultima),
                'asignatura' => $this->reglas->asignatura($ultima) ?? $this->mencionado($valor, $ultima),
                'desde', 'hasta' => $fechas[$clave] ?? null,
                'solo_vencidas' => $this->reglas->soloVencidas($ultima),
                'incluir_vencidas' => $this->reglas->incluirVencidas($ultima),
                'nota_limite' => $this->reglas->notaLimite($ultima),
                'docente' => $esDocente ? null : $nombre($valor),
                // Si el modelo eligió bien la consulta pero omitió el nombre, se busca en la conversación.
                'estudiante' => $nombre($valor) ?? $this->reglas->estudianteEnTexto($usuario, $conversacion),
                'texto' => $nombre($valor) ?? (isset($parametros['grado']) ? $this->reglas->estudianteEnTexto($usuario, $conversacion) : null),
                default => $nombre($valor),
            };
        }

        return array_filter($validos, fn ($v) => $v !== null && $v !== '' && $v !== false);
    }

    /** El valor si alguna de sus palabras (3+ letras) aparece en el texto; si no, null. */
    private function mencionado(mixed $valor, string $texto): ?string
    {
        if (! is_string($valor)) {
            return null;
        }
        $palabras = array_filter(explode(' ', $this->reglas->normalizar($valor)), fn ($p) => mb_strlen($p) >= 3);
        foreach ($palabras as $p) {
            if (preg_match('/\b'.preg_quote($p, '/').'/', $texto)) {
                return $valor;
            }
        }

        return null;
    }

    /** El modelo está cargado en memoria (tras reiniciar Ollama no lo está hasta la primera pregunta). */
    public function cargado(): bool
    {
        try {
            $modelos = Http::timeout(3)->get($this->url('/api/ps'))->throw()->json('models', []);
        } catch (ConnectionException|RequestException) {
            return false;
        }

        return collect($modelos)->contains(fn ($m) => ($m['name'] ?? '') === config('services.ollama.model'));
    }

    /**
     * Deja cargadas en Ollama las instrucciones del rol del usuario (caché de contexto), para que la primera
     * pregunta que llegue al modelo no tenga que procesarlas desde cero (pasa de ~15-30 s a ~2-4 s).
     */
    public function precalentar(Usuario $usuario): void
    {
        $saludo = [['rol' => 'usuario', 'contenido' => 'hola']];
        $this->elegir($usuario, $this->herramientas->disponibles($usuario), $saludo);
        $this->conversar($usuario, $saludo);
    }

    /** Paso 1: el modelo elige una consulta. La respuesta está restringida por un esquema JSON. */
    private function elegir(Usuario $usuario, array $herramientas, array $historial): array
    {
        $mensajes = [['role' => 'system', 'content' => $this->instruccionesEnrutador($usuario, $herramientas)]];
        foreach ($historial as $mensaje) {
            $mensajes[] = ['role' => $mensaje['rol'] === 'asistente' ? 'assistant' : 'user', 'content' => mb_substr($mensaje['contenido'], 0, $mensaje['rol'] === 'asistente' ? 200 : 400)];
        }

        // Salida mínima: la consulta y, si hay, el nombre de una persona. Grado, sección, día, asignatura y fechas
        // los extraen las reglas del texto (más rápido y exacto que pedírselos al modelo).
        $esquema = [
            'type' => 'object',
            'properties' => [
                'herramienta' => ['type' => 'string', 'enum' => [...array_keys($herramientas), self::NINGUNA]],
                'nombre' => ['type' => 'string'],
            ],
            'required' => ['herramienta', 'nombre'],
        ];

        $decision = json_decode($this->chat($mensajes, $esquema, 40), true);
        if (! is_array($decision)) {
            return ['herramienta' => self::NINGUNA];
        }
        $herramienta = (string) ($decision['herramienta'] ?? self::NINGUNA);
        $campo = collect(['estudiante', 'texto', 'docente'])->first(fn ($c) => isset($herramientas[$herramienta]['parametros'][$c]));

        return ['herramienta' => $herramienta, 'argumentos' => $campo ? [$campo => (string) ($decision['nombre'] ?? '')] : []];
    }

    /**
     * Paso 2, solo si ninguna consulta sirve: el modelo reconoce un tema de la guía (y se responde con sus pasos,
     * no con texto del modelo) o redacta una contestación breve.
     *
     * @return array{respuesta: string, enlaces: array}
     */
    private function conversar(Usuario $usuario, array $historial): array
    {
        $rol = $this->politica->rol($usuario);
        $temas = $this->guia->temas($rol);
        $lista = collect($temas)->map(fn ($titulo, $id) => "{$id}: {$titulo}")->implode("\n");
        $nombreRol = mb_strtoupper($rol);
        $instrucciones = <<<TXT
        AYUDA PARA {$nombreRol}. Atiendes a un usuario del sistema de un colegio. Responde solo JSON.
        "tema": la tarea del sistema que necesita hacer, de esta lista, o "ninguno" si no pregunta por ninguna:
        {$lista}
        "respuesta": "" si hay tema. Si es "ninguno", contesta solo en español, en una o dos frases, con amabilidad.
        No inventes datos del colegio (notas, nombres, fechas, montos) ni opciones del sistema: si no sabes algo, dilo.
        TXT;
        $mensajes = [['role' => 'system', 'content' => $instrucciones]];
        foreach (array_slice($historial, -3) as $mensaje) {
            $mensajes[] = ['role' => $mensaje['rol'] === 'asistente' ? 'assistant' : 'user', 'content' => mb_substr($mensaje['contenido'], 0, 300)];
        }
        $decision = json_decode($this->chat($mensajes, [
            'type' => 'object',
            'properties' => [
                'tema' => ['type' => 'string', 'enum' => [...array_keys($temas), 'ninguno']],
                'respuesta' => ['type' => 'string'],
            ],
            'required' => ['tema', 'respuesta'],
        ], 120), true);

        return $this->guia->tema($rol, (string) ($decision['tema'] ?? ''))
            ?? $this->guia->alternativa($rol, $this->reglas->normalizar((string) end($historial)['contenido']))
            ?? ['respuesta' => (string) ($decision['respuesta'] ?? ''), 'enlaces' => []];
    }

    /** Instrucciones cortas: con menos texto el modelo en CPU responde antes. Se arman igual para cada rol (caché de Ollama). */
    private function instruccionesEnrutador(Usuario $usuario, array $herramientas): string
    {
        $lista = collect($herramientas)->map(fn ($h, $nombre) => "{$nombre}: {$h['descripcion']}")->implode("\n");
        $docente = $this->politica->rol($usuario) === 'docente'
            ? "\nEl usuario es docente: \"mis clases\", \"mis estudiantes\" y \"mi horario\" se consultan sin nombre." : '';

        // El rol va al inicio a propósito: Ollama reutiliza el espacio de memoria cuyo texto empieza igual, y así cada
        // rol conserva el suyo en vez de desplazar al de otro (OLLAMA_NUM_PARALLEL = 6: consulta y ayuda de cada rol).
        $rol = mb_strtoupper($this->politica->rol($usuario));

        return <<<TXT
        {$rol}: personal de un colegio que consulta información.
        Clasifica la última pregunta del usuario (personal de un colegio) en UNA consulta. Responde solo JSON.
        "nombre": nombre propio de un estudiante o docente que el usuario escribió; "" si no escribió ninguno
        (un grado, una sección o "mis estudiantes" no son nombres).
        Si pide datos del colegio, elige SIEMPRE una consulta. Usa "ninguna" solo para saludos, temas ajenos al
        colegio o pedidos de crear, registrar, modificar o borrar algo.
        Si la pregunta continúa la conversación ("¿y sus notas?"), usa el nombre mencionado antes.{$docente}
        Consultas:
        {$lista}
        Ejemplos:
        "alumnos que van reprobando" -> {"herramienta":"estudiantes_en_riesgo","nombre":""}
        "promedio de Ana Pérez" -> {"herramienta":"notas_estudiante","nombre":"Ana Pérez"}
        "quiénes faltan más en 2do" -> {"herramienta":"estudiantes_con_ausencias","nombre":""}
        "faltas de Luis Gómez" -> {"herramienta":"asistencia_estudiante","nombre":"Luis Gómez"}
        "alumnos de cuarto B" -> {"herramienta":"buscar_estudiantes","nombre":""}
        "quién está a cargo de 1ro" -> {"herramienta":"encargados_grado","nombre":""}
        "quién da inglés en 3ro" -> {"herramienta":"clases","nombre":""}
        "quiénes no han pagado" -> {"herramienta":"cuentas_pendientes","nombre":""}
        "registrar la asistencia" -> {"herramienta":"ninguna","nombre":""}
        TXT;
    }

    private function ayuda(array $herramientas): string
    {
        return 'No tengo una consulta para eso. Solo consulto información del colegio (sin modificarla), por ejemplo: '
            .collect($herramientas)->keys()->take(6)->map(fn ($n) => str_replace('_', ' ', $n))->implode(', ')
            .'. ¿Qué desea saber?';
    }

    private function chat(array $mensajes, ?array $formato = null, int $maximoTokens = 300): string
    {
        $cuerpo = [
            'model' => config('services.ollama.model'),
            'messages' => $mensajes,
            'stream' => false,
            'keep_alive' => '24h',
            // Siempre las mismas opciones: si cambian, Ollama recarga el modelo y pierde las instrucciones en caché.
            'options' => ['temperature' => 0, 'num_ctx' => 2048, 'num_predict' => $maximoTokens],
        ];
        if ($formato !== null) {
            $cuerpo['format'] = $formato;
        }
        try {
            $respuesta = Http::timeout((int) config('services.ollama.timeout'))
                ->post($this->url('/api/chat'), $cuerpo)->throw();
        } catch (ConnectionException|RequestException $e) {
            Log::warning('Asistente: no se pudo consultar el modelo local.', ['error' => mb_substr($e->getMessage(), 0, 500)]);
            abort(503, 'El asistente no está disponible en este momento. Intente de nuevo en unos minutos.');
        }

        return (string) $respuesta->json('message.content', '');
    }

    private function limpiar(string $texto): string
    {
        return trim(preg_replace('/<think>.*?<\/think>/s', '', $texto));
    }

    private function url(string $ruta): string
    {
        return rtrim((string) config('services.ollama.url'), '/').$ruta;
    }
}
