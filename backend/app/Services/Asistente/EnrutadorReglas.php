<?php

namespace App\Services\Asistente;

use App\Models\Usuario;
use App\Policies\Api\ResourcePolicy;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Ruta rápida del asistente: reconoce con reglas las preguntas frecuentes y extrae sus datos (grado, sección,
 * día, asignatura, nombres) sin usar el modelo, en milisegundos y siempre de la misma forma.
 *
 * Es conservadora: si la pregunta es ambigua, larga, depende de la conversación anterior o un nombre no
 * coincide con nadie, devuelve null y decide el modelo. Los extractores también sirven para validar los
 * argumentos que propone el modelo (solo se aceptan datos que el usuario escribió).
 */
class EnrutadorReglas
{
    private const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

    private const DIAS = ['lunes' => 'Lunes', 'martes' => 'Martes', 'miercoles' => 'Miércoles', 'jueves' => 'Jueves',
        'viernes' => 'Viernes', 'sabado' => 'Sábado', 'domingo' => 'Domingo'];

    private const ORDINALES = ['primer' => 1, 'primero' => 1, 'segundo' => 2, 'tercer' => 3, 'tercero' => 3, 'cuarto' => 4, 'quinto' => 5, 'sexto' => 6];

    private const MAXIMO_PALABRAS = 16;

    // Formas comunes de llamar a una asignatura => palabra de su nombre en la base.
    private const ALIAS_ASIGNATURA = ['mate' => 'precalculo', 'mates' => 'precalculo', 'matematica' => 'precalculo', 'matematicas' => 'precalculo',
        'calculo' => 'precalculo', 'ingles' => 'idioma', 'lenguaje' => 'lengua', 'deporte' => 'fisica', 'deportes' => 'fisica',
        'compu' => 'computacion', 'informatica' => 'computacion', 'sociales' => 'ciudadania', 'civica' => 'ciudadania', 'religion' => 'biblia'];

    // "sin faltas", "no deben", "mejores notas": una consulta normal mostraría lo contrario.
    private const INVIERTE = '/\b(?:sin|no|nunca|ningun|ninguna|ninguno|excepto|mejor|mejores|mayor|superior|arriba|mas alt[oa]s?|menos (?:faltas|ausencias|inasistencias))\b/';

    // Palabras que cierran un nombre ("notas de Ana López en inglés este año").
    private const FIN_NOMBRE = '(?:\s+(?:en|de la materia|del|este|esta|durante|por favor|y)\b.*)?$';

    public function __construct(private ResourcePolicy $politica, private GuiaSistema $guia) {}

    /**
     * @param  array<int, array{rol: string, contenido: string}>  $historial
     * @return array{herramienta: string, argumentos: array, respuesta: string}|null
     */
    public function decidir(Usuario $usuario, array $historial): ?array
    {
        $original = trim((string) end($historial)['contenido']);
        $t = $this->normalizar($original);
        if ($t === '' || str_word_count($t) > self::MAXIMO_PALABRAS) {
            return null;
        }
        // 1. Cómo o dónde hacer algo, y pedidos de escritura (el asistente solo consulta): se orienta con la guía.
        $rol = $this->politica->rol($usuario);
        $pedido = $this->guia->esPedido($t);
        if ($pedido || ($this->guia->esSobreElUso($t) && $this->estudianteEnTexto($usuario, $t) === null)) {
            $guia = $this->guia->orientar($rol, $t);
            if ($guia !== null) {
                return $this->ninguna(($pedido ? 'Yo solo consulto información, pero le indico cómo hacerlo. ' : '').$guia['respuesta'], $guia['enlaces']);
            }
            if ($pedido) {
                return $this->ninguna('Solo puedo hacer consultas de lectura. Para crear, modificar o eliminar información use las opciones del sistema.');
            }
        }
        if ($this->dependeDelContexto($t, count($historial) > 1)) {
            return $this->seguimiento($usuario, $historial, $t);
        }
        $docente = $rol === 'docente';

        // 2. Saludos, agradecimientos y ayuda.
        if (preg_match('/^(?:(?:hola|buenas|buenos|dias|tardes|noches|hey|que tal|saludos|asistente|como estas)\s*)+$/', $t)) {
            return $this->ninguna('¡Hola! ¿Qué desea consultar? Puedo buscar estudiantes, notas, asistencia, horarios y más, o indicarle cómo usar el sistema.');
        }
        if (preg_match('/^(?:(?:gracias|muchas|ok|okay|vale|perfecto|genial|excelente|listo|bien|adios|hasta luego|chao|entendido)\s*)+$/', $t)) {
            return $this->ninguna('¡Con gusto! Si necesita consultar algo más, aquí estoy.');
        }
        if (preg_match('/^(?:ayuda|que (?:puedes|sabes) hacer|en que (?:me )?(?:puedes|podes) ayudar|que puedo (?:consultar|preguntar)|como funcionas)$/', $t)) {
            return $this->ninguna('');
        }

        if (preg_match(self::INVIERTE, preg_replace('/\b(?:no han pagado|sin pagar)\b/', '', $t))) {
            // No hay consultas para "los que no faltan" o "los mejores promedios": se dice en vez de mostrar lo opuesto.
            $sinConsulta = preg_match('/\b(?:faltas?|faltado|faltan|ausencias|inasistencias|notas?|promedios?|rendimiento|riesgo|reprob\w*|deben?|deudas?|mora|vencid[oa]s?|mejor(?:es)? (?:alumn[oa]s?|estudiantes?))\b/', $t)
                && $this->estudianteEnTexto($usuario, $t) === null;

            $enlaces = $this->guia->apartadoRelacionado($rol, $t);

            return $sinConsulta ? $this->ninguna('No tengo una consulta para eso. Sí puedo mostrar los estudiantes en riesgo, los que tienen más ausencias '
                .'o las notas y la asistencia de un estudiante.'.($enlaces ? " También puede revisarlo en {$enlaces[0]['etiqueta']}." : ''), $enlaces) : null;
        }

        $grado = $this->grado($t);
        $seccion = $this->seccion($original, $t);
        $asignatura = $this->asignatura($t);

        // 3. Consultas sobre un estudiante concreto (el nombre debe coincidir con alguien visible para el usuario).
        if (preg_match('/\b(?:asistencia|ausencias|faltas|inasistencias|tardanzas)\s+(?:de|del)\s+(?:(?:el|la)\s+)?(?:(?:estudiante|alumn[oa])\s+)?(.+?)'.self::FIN_NOMBRE.'/', $t, $m)
            && $this->estudianteExiste($usuario, $m[1])) {
            return $this->consulta('asistencia_estudiante', ['estudiante' => $m[1]] + $this->fechas($t));
        }
        if (preg_match('/\b(?:notas|calificaciones|promedios?|rendimiento|boleta)\s+(?:de|del)\s+(?:(?:el|la)\s+)?(?:(?:estudiante|alumn[oa])\s+)?(.+?)'.self::FIN_NOMBRE.'/', $t, $m)
            && $this->estudianteExiste($usuario, $m[1])) {
            return $this->consulta('notas_estudiante', ['estudiante' => $m[1], 'asignatura' => $asignatura]);
        }
        if (preg_match('/\b(?:cuanto|que)\s+(?:debe|adeuda|tiene pendiente)\s+(?:(?:el|la)\s+)?(?:(?:estudiante|alumn[oa])\s+)?(.+?)'.self::FIN_NOMBRE.'/', $t, $m)
            || preg_match('/\b(?:cuentas?|cuotas?|deudas?|saldos?|pagos pendientes)\s+(?:pendientes?\s+)?(?:de|del)\s+(?:(?:el|la)\s+)?(?:(?:estudiante|alumn[oa])\s+)?(.+?)'.self::FIN_NOMBRE.'/', $t, $m)) {
            if ($this->estudianteExiste($usuario, $m[1])) {
                return $this->consulta('cuentas_pendientes', ['estudiante' => $m[1], 'solo_vencidas' => $this->soloVencidas($t)]);
            }
        }
        if (preg_match('/^(?:busca|buscar|buscame|encuentra|encontrar|datos de|informacion de|quien es|nie de|donde esta)\s+(?:(?:a|al|el|la)\s+)?(?:(?:estudiante|alumn[oa])\s+)?(.+?)'.self::FIN_NOMBRE.'/', $t, $m)
            && ! preg_match('/^(?:estudiantes|alumnos|los|las)\b/', $m[1]) && $this->estudianteExiste($usuario, $m[1])) {
            return $this->consulta('buscar_estudiantes', ['texto' => $m[1]]);
        }
        // Nombre de un estudiante en cualquier parte de la frase ("¿cuántas veces ha faltado Diego Arce?").
        $tema = $this->temaEstudiante($t);
        if ($tema !== null && ($nombre = $this->estudianteEnTexto($usuario, $t)) !== null) {
            return $this->consultaDeEstudiante($tema, $nombre, $t);
        }

        // 4. Consultas generales por tema (el orden resuelve las coincidencias de palabras).
        $dia = $this->dia($t);
        if (preg_match('/\bhorarios?\b|\bque (?:me |nos |le |te )?toca\b|\b(?:primera|siguiente|proxima|ultima) clase\b|\ba que hora\b/', $t)
            || ($dia !== null && preg_match('/\b(?:clases?|materias?)\b/', $t))) {
            return $this->consulta('horario', ['grado' => $grado, 'seccion' => $seccion, 'dia' => $dia, 'asignatura' => $asignatura,
                'docente' => $docente ? null : $this->docenteMencionado($usuario, $t)]);
        }
        if (preg_match('/\b(?:encargad[oa]s?|guias?|titular(?:es)?|docentes? guia|a cargo de)\b/', $t)) {
            return $this->consulta('encargados_grado', ['grado' => $grado]);
        }
        if (preg_match('/\btareas?\b/', $t)) {
            return $this->consulta('tareas', ['grado' => $grado, 'asignatura' => $asignatura, 'incluir_vencidas' => $this->incluirVencidas($t)]);
        }
        if (preg_match('/\b(?:cobrad[oa]s?|recaudad[oa]s?|recaudacion|ingresos?|cobros|se (?:cobro|cobraron|recaudo|recaudaron|pago|pagaron)|cuanto (?:se )?(?:ha |han )?(?:cobr|recaud|ingres)\w*|pagos (?:registrados|recibidos|realizados|del|de este|de esta|de hoy|de ayer|de la)|cuanto se (?:ha |han )?(?:cobrado|pagado|recaudado)|cuanto (?:han|ha) pagado|total (?:cobrado|de pagos|pagado))\b/', $t)) {
            return $this->consulta('resumen_pagos', $this->fechas($t, mesPorDefecto: true));
        }
        if (preg_match('/\b(?:vencid[oa]s?|en mora|morosos?|morosidad|deben|quien(?:es)? debe(?:n)?|debe(?:n)? cuotas|deudas?|deudores|adeudan|cuotas? pendientes?|cuentas? (?:pendientes?|por cobrar)|saldos? pendientes?|pendientes? de pago|no han pagado|sin pagar)\b/', $t)) {
            return $this->consulta('cuentas_pendientes', ['solo_vencidas' => $this->soloVencidas($t)]);
        }
        if (preg_match('/\b(?:riesgo|reprob\w*|van mal|va mal|bajo rendimiento|rendimiento bajo|promedios? bajos?|notas? bajas?|malas notas|peor(?:es)? (?:notas|promedios)|(?:promedio|nota) (?:menor|inferior|por debajo) (?:a|que|de))\b/', $t)) {
            return $this->consulta('estudiantes_en_riesgo', ['grado' => $grado, 'asignatura' => $asignatura, 'nota_limite' => $this->notaLimite($t)]);
        }
        if (preg_match('/\b(?:mas (?:ausencias|faltas|inasistencias)|faltan mas|faltaron|han faltado|faltado mas|ausentismo|inasistencias|ausencias|faltas)\b/', $t)) {
            return $this->consulta('estudiantes_con_ausencias', ['grado' => $grado] + $this->fechas($t));
        }
        if (preg_match('/\b(?:anuncios?|comunicados?|avisos?|noticias)\b/', $t)) {
            return $this->consulta('anuncios', []);
        }
        if (preg_match('/\b(?:cuantos|cuantas|cantidad de|numero de|total de)\s+(?:estudiantes|alumnos|alumnas|ninos|ninas|chicos|chicas|matriculados|inscritos|matriculas)\b/', $t)
            || preg_match('/\b(?:matriculas?|matriculados|inscritos)\s+(?:de|del|en|por)\b/', $t)) {
            return $this->consulta('contar_estudiantes', ['grado' => $grado]);
        }
        if (preg_match('/\b(?:mis clases|que clases|cuantas clases|clases (?:tengo|da|imparte|tiene|dicta|doy)|que (?:materias|asignaturas)|(?:materias|asignaturas) (?:tengo|da|imparte|dicta|doy)|carga (?:academica|horaria)|quien (?:da|imparte|dicta|ensena)|(?:que|cual) (?:docente|profesor|profesora|maestro|maestra|profe) (?:da|imparte|dicta|ensena|tiene)|doy clases?|(?:secciones|grados) (?:doy|tengo|atiendo))\b/', $t)) {
            return $this->consulta('clases', ['grado' => $grado, 'asignatura' => $asignatura,
                'docente' => $docente ? null : $this->docenteMencionado($usuario, $t)]);
        }
        if (preg_match('/\b(?:docentes|profesores|profesoras|maestros|maestras|planta docente)\b/', $t) || preg_match('/\btelefono (?:de|del) (?:la |el )?(?:profe|profesor|profesora|docente|maestro|maestra)\b/', $t)) {
            return $this->consulta('docentes', ['texto' => $this->docenteMencionado($usuario, $t)]);
        }
        if (preg_match('/\b(?:estudiantes|alumnos|alumnas|listado|lista de)\b/', $t) && ($grado || $seccion || ($docente && preg_match('/\bmis\b/', $t)))) {
            return $this->consulta('buscar_estudiantes', ['grado' => $grado, 'seccion' => $seccion]);
        }

        return null;
    }

    /**
     * "¿Y su asistencia?" después de "notas de Ana López": se reutiliza el estudiante de la pregunta anterior
     * si esa pregunta lo identificaba con las reglas. Cualquier otro seguimiento lo resuelve el modelo.
     */
    private function seguimiento(Usuario $usuario, array $historial, string $t): ?array
    {
        $herramienta = $this->temaEstudiante($t);
        if ($herramienta === null || preg_match('/\b(?:los|las|todos|todas|estudiantes|alumnos)\b/', $t)) {
            return null;
        }
        for ($i = count($historial) - 2; $i >= 0; $i--) {
            if ($historial[$i]['rol'] !== 'usuario') {
                continue;
            }
            $anterior = $this->decidir($usuario, [$historial[$i]]);
            $estudiante = $anterior['argumentos']['estudiante'] ?? $anterior['argumentos']['texto'] ?? null;
            if ($anterior === null || $estudiante === null) {
                return null;
            }

            return $this->consultaDeEstudiante($herramienta, $estudiante, $t);
        }

        return null;
    }

    /** Qué se pregunta sobre un estudiante concreto, según las palabras de la frase. */
    private function temaEstudiante(string $t): ?string
    {
        return match (true) {
            (bool) preg_match('/\b(?:asistencia|ausencias|faltas|inasistencias|tardanzas|falt(?:o|ado|ando|a)|ha venido|asistio|ausente)\b/', $t) => 'asistencia_estudiante',
            (bool) preg_match('/\b(?:notas|calificaciones|promedios?|rendimiento|boleta|como (?:le )?va)\b/', $t) => 'notas_estudiante',
            (bool) preg_match('/\b(?:debe|deuda|deudas|cuentas?|cuotas?|saldo|pendiente de pago|ha pagado|pago)\b/', $t) => 'cuentas_pendientes',
            (bool) preg_match('/\b(?:datos|nie|seccion|grado|informacion|quien es|donde esta|en que grado|busca\w*|encuentra)\b/', $t) => 'buscar_estudiantes',
            default => null,
        };
    }

    private function consultaDeEstudiante(string $herramienta, string $estudiante, string $t): array
    {
        return $this->consulta($herramienta, match ($herramienta) {
            'asistencia_estudiante' => ['estudiante' => $estudiante] + $this->fechas($t),
            'notas_estudiante' => ['estudiante' => $estudiante, 'asignatura' => $this->asignatura($t)],
            'cuentas_pendientes' => ['estudiante' => $estudiante, 'solo_vencidas' => $this->soloVencidas($t)],
            default => ['texto' => $estudiante],
        });
    }

    /**
     * Busca en la frase 2 o 3 palabras seguidas que formen el nombre de un estudiante visible para el usuario.
     * Se prueban primero las combinaciones más largas; se descartan palabras comunes de las preguntas.
     */
    public function estudianteEnTexto(Usuario $usuario, string $t): ?string
    {
        $comunes = ['que', 'cual', 'cuales', 'cuanto', 'cuanta', 'cuantas', 'cuantos', 'como', 'donde', 'quien', 'quienes', 'cuando',
            'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'y', 'a', 'al', 'por', 'para', 'con', 'es', 'esta', 'este', 'son',
            'ha', 'han', 'tiene', 'tienen', 'veces', 'notas', 'nota', 'asistencia', 'faltado', 'falta', 'faltas', 'debe', 'deben',
            'grado', 'seccion', 'estudiante', 'alumno', 'alumna', 'datos', 'informacion', 'me', 'mi', 'su', 'sus', 'dame', 'puedes',
            'dar', 'ver', 'mostrar', 'muestrame', 'ano', 'hoy', 'busca', 'buscar', 'encuentra', 'va', 'promedio', 'calificaciones',
            'saldo', 'cuenta', 'cuotas', 'pagado', 'pago', 'venido', 'nie', 'necesito', 'quiero', 'saber', 'sobre', 'favor'];
        $palabras = explode(' ', $t);
        $consultas = 0;
        foreach ([3, 2] as $largo) {
            for ($i = 0; $i + $largo <= count($palabras); $i++) {
                $ventana = array_slice($palabras, $i, $largo);
                if (array_intersect($ventana, $comunes) !== [] || min(array_map('mb_strlen', $ventana)) < 3) {
                    continue;
                }
                if (++$consultas > 8) {
                    return null;
                }
                $nombre = implode(' ', $ventana);
                if ($this->estudianteExiste($usuario, $nombre)) {
                    return $nombre;
                }
            }
        }

        return null;
    }

    // ---------------------------------------------------------------- Extractores (también validan al modelo)

    public function normalizar(string $texto): string
    {
        $texto = strtr(mb_strtolower($texto), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n', '°' => 'o', 'º' => 'o']);
        $texto = preg_replace('/[¿?¡!.,;:"«»()]+/u', ' ', $texto);

        return trim(preg_replace('/\s+/', ' ', $texto));
    }

    /** "2do", "segundo grado", "grado 2", "parvularia"... → "2do" / "Parvularia"; null si no se menciona. */
    public function grado(string $t): ?string
    {
        if (preg_match('/\b(?:parvularia|parvulario|parvulos|kinder|kinders|preparatoria|prepa)\b/', $t)) {
            return 'Parvularia';
        }
        if (preg_match('/\b([1-9])\s*(?:ro|do|er|to|mo|vo|no|o)\b/', $t, $m)
            || preg_match('/\b([1-9])\s+(?:grado|basico)\b/', $t, $m) || preg_match('/\bgrado\s+([1-9])\b/', $t, $m)) {
            return $this->ordinal((int) $m[1]);
        }
        $ordinales = implode('|', array_keys(self::ORDINALES));
        if (preg_match('/\b('.$ordinales.')\s+(?:grado|basico)\b/', $t, $m)
            || preg_match('/\b(?:de|en|del|para|a)\s+('.$ordinales.')\b(?!\s+(?:periodo|trimestre|semestre|lugar|bloque|dia|hora))/', $t, $m)) {
            return $this->ordinal(self::ORDINALES[$m[1]]);
        }

        return null;
    }

    /** Letra de sección: "sección B", "4to A" (mayúscula, para no confundir con la preposición "a"). */
    public function seccion(string $original, string $t): ?string
    {
        if (preg_match('/\bseccion\s+([a-f])\b/', $t, $m)) {
            return mb_strtoupper($m[1]);
        }
        $sinTildes = strtr($original, ['á' => 'a', 'Á' => 'A', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', '°' => 'o', 'º' => 'o']);
        if (preg_match('/\b[1-9]\s*(?:ro|do|er|to|mo|o)?\s*(?:[Bb]asico\s+|[Gg]rado\s+)?([A-F])\b/u', $sinTildes, $m)
            || preg_match('/\b[Pp]arvularia(?:\s*\d)?\s+([A-F])\b/u', $sinTildes, $m)
            || preg_match('/\b(?:[Pp]rimer[o]?|[Ss]egundo|[Tt]ercer[o]?|[Cc]uarto|[Qq]uinto|[Ss]exto)\s+(?:[Gg]rado\s+|[Bb]asico\s+)?([A-F])\b/u', $sinTildes, $m)) {
            return $m[1];
        }

        return null;
    }

    public function dia(string $t): ?string
    {
        if (preg_match('/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/', $t, $m)) {
            return self::DIAS[$m[1]];
        }
        if (preg_match('/\bhoy\b/', $t)) {
            return array_values(self::DIAS)[$this->hoy()->dayOfWeekIso - 1];
        }
        if (preg_match('/\b(?:manana|pasado manana)\b/', $t) && ! preg_match('/\b(?:en|por|de) la manana\b/', $t)) {
            return array_values(self::DIAS)[$this->hoy()->addDays(str_contains($t, 'pasado manana') ? 2 : 1)->dayOfWeekIso - 1];
        }

        return null;
    }

    /**
     * Asignatura mencionada: el nombre de la base si una sola coincide mejor, o la palabra escrita si coinciden
     * varias ("ciencias" filtra Ciencias de la computación y Ciencias y Tecnología).
     */
    public function asignatura(string $t): ?string
    {
        $palabras = [];
        foreach (explode(' ', $t) as $p) {
            $palabras[rtrim($p, 's')] = true;
            if (isset(self::ALIAS_ASIGNATURA[$p])) {
                $palabras[rtrim(self::ALIAS_ASIGNATURA[$p], 's')] = true;
            }
        }
        $puntos = [];
        $coincide = null;
        foreach ($this->asignaturas() as $nombre) {
            foreach (explode(' ', $this->normalizar($nombre)) as $p) {
                if (mb_strlen($p) >= 5 && $p !== 'educacion' && isset($palabras[rtrim($p, 's')])) {
                    $puntos[$nombre] = ($puntos[$nombre] ?? 0) + 1;
                    $coincide = $p;
                }
            }
        }
        if ($puntos === []) {
            return null;
        }
        $mejores = array_keys($puntos, max($puntos), true);

        return count($mejores) === 1 ? $mejores[0] : $coincide;
    }

    /** Rango de fechas mencionado: hoy, ayer, esta semana, este mes, mes pasado, un mes por nombre, este año. */
    public function fechas(string $t, bool $mesPorDefecto = false): array
    {
        $hoy = $this->hoy();
        $rango = match (true) {
            (bool) preg_match('/\bhoy\b/', $t) => [$hoy, $hoy],
            (bool) preg_match('/\bayer\b/', $t) => [$hoy->copy()->subDay(), $hoy->copy()->subDay()],
            (bool) preg_match('/\b(?:esta|la) semana\b/', $t) => [$hoy->copy()->startOfWeek(), $hoy],
            (bool) preg_match('/\b(?:semana pasada|ultima semana)\b/', $t) => [$hoy->copy()->subWeek()->startOfWeek(), $hoy->copy()->subWeek()->endOfWeek()],
            (bool) preg_match('/\b(?:mes pasado|ultimo mes|mes anterior)\b/', $t) => [$hoy->copy()->subMonthNoOverflow()->startOfMonth(), $hoy->copy()->subMonthNoOverflow()->endOfMonth()],
            (bool) preg_match('/\b(?:este|el) ano\b|\ben el ano\b/', $t) => [$hoy->copy()->startOfYear(), $hoy],
            (bool) preg_match('/\b('.implode('|', self::MESES).')\b/', $t, $m) => $this->mes(array_search($m[1], self::MESES, true) + 1),
            $mesPorDefecto || (bool) preg_match('/\beste mes\b/', $t) => [$hoy->copy()->startOfMonth(), $hoy],
            default => null,
        };

        return $rango ? ['desde' => $rango[0]->toDateString(), 'hasta' => $rango[1]->toDateString()] : [];
    }

    /** Tareas ya vencidas o todas (no "que vencen pronto", que son las pendientes). */
    public function incluirVencidas(string $t): bool
    {
        return (bool) preg_match('/\b(?:todas|vencidas?|vencieron|ya vencio|pasadas?|ya pasaron|anteriores|entregadas?|atrasadas?)\b/', $t);
    }

    public function soloVencidas(string $t): bool
    {
        return (bool) preg_match('/\b(?:vencid[oa]s?|en mora|morosos?|morosidad|atrasad[oa]s?|retrasad[oa]s?)\b/', $t);
    }

    public function notaLimite(string $t): ?float
    {
        return preg_match('/\b(?:menor|inferior|por debajo|abajo|menos)\s+(?:a|que|de)\s+(\d+(?:\.\d+)?)\b/', $t, $m) ? (float) $m[1] : null;
    }

    /** Preguntas que se apoyan en la conversación anterior ("¿y su asistencia?") las resuelve el modelo. */
    public function dependeDelContexto(string $t, bool $hayHistorial): bool
    {
        return $hayHistorial && (bool) preg_match('/^(?:y|e|tambien|ademas|entonces|ahora)\b|\b(?:su|sus|el mismo|la misma|ese|esa|esos|esas|este estudiante|esta estudiante|ella|el alumno|la alumna|lo mismo)\b/', $t);
    }

    // ---------------------------------------------------------------- Apoyo

    private function consulta(string $herramienta, array $argumentos): array
    {
        return ['herramienta' => $herramienta, 'argumentos' => array_filter($argumentos, fn ($v) => $v !== null && $v !== '' && $v !== false), 'respuesta' => ''];
    }

    private function ninguna(string $respuesta, array $enlaces = []): array
    {
        return ['herramienta' => 'ninguna', 'argumentos' => [], 'respuesta' => $respuesta, 'enlaces' => $enlaces];
    }

    private function ordinal(int $n): string
    {
        return $n.match ($n) {
            1, 3 => 'ro', 2 => 'do', 4, 5, 6 => 'to', 7, 8 => 'mo', default => 'no',
        };
    }

    private function mes(int $numero): array
    {
        $inicio = Carbon::create($this->hoy()->year, $numero, 1)->startOfDay();
        if ($inicio->isAfter($this->hoy())) {
            $inicio->subYear();
        }

        return [$inicio, $inicio->copy()->endOfMonth()->min($this->hoy())];
    }

    /** Fecha local: la aplicación guarda en UTC y allí el día cambia a las 6 p. m. de El Salvador. */
    public function hoy(): Carbon
    {
        return Carbon::parse(now('America/El_Salvador')->toDateString());
    }

    private function asignaturas(): array
    {
        return Cache::remember('asistente:asignaturas', 600, fn () => DB::table('asignaturas')->orderBy('nombre')->pluck('nombre')->all());
    }

    /** Hay al menos un estudiante visible cuyo nombre contiene todas las palabras (o con ese NIE). */
    public function estudianteExiste(Usuario $usuario, string $nombre): bool
    {
        $nombre = $this->normalizar($nombre);
        $palabras = array_values(array_filter(explode(' ', $nombre), fn ($p) => mb_strlen($p) > 1));
        if ($palabras === [] || count($palabras) > 5) {
            return false;
        }
        $q = $this->politica->consulta($usuario, 'estudiantes');
        $q->where(function ($w) use ($palabras, $nombre) {
            $w->where(function ($todas) use ($palabras) {
                foreach ($palabras as $p) {
                    $todas->whereRaw("translate(lower(concat_ws(' ', estudiantes.nombres, estudiantes.apellidos)), 'áéíóúüñ', 'aeiouun') like ?", ['%'.$p.'%']);
                }
            })->orWhere('estudiantes.codigo_nie', $nombre);
        });

        return $q->exists();
    }

    /** Nombre de docente mencionado tras "profe", "da", "imparte"... solo si coincide con un docente visible. */
    private function docenteMencionado(Usuario $usuario, string $t): ?string
    {
        if (! preg_match('/\b(?:profe|profesor|profesora|docente|maestro|maestra|da|imparte|dicta|tiene)\s+(?:(?:el|la)\s+)?([a-z]+(?:\s+[a-z]+)?)'.self::FIN_NOMBRE.'/', $t, $m)) {
            return null;
        }

        return $this->docenteExiste($usuario, $m[1]) ? $m[1] : null;
    }

    /** Hay al menos un docente visible cuyo nombre contiene todas las palabras. */
    public function docenteExiste(Usuario $usuario, string $nombre): bool
    {
        $palabras = array_filter(explode(' ', $this->normalizar($nombre)), fn ($p) => mb_strlen($p) > 2);
        if ($palabras === [] || count($palabras) > 5) {
            return false;
        }
        $q = $this->politica->consulta($usuario, 'docente');
        foreach ($palabras as $p) {
            $q->whereRaw("translate(lower(concat_ws(' ', docente.nombres, docente.apellidos)), 'áéíóúüñ', 'aeiouun') like ?", ['%'.$p.'%']);
        }

        return $q->exists();
    }
}
