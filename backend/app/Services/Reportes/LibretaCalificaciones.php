<?php

namespace App\Services\Reportes;

use App\Support\PeriodosAcademicos;
use DOMDocument;
use DOMElement;
use DOMXPath;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use ZipArchive;

/**
 * Libreta de calificaciones en Word a partir de la plantilla oficial del colegio
 * (resources/plantillas/libreta_calificaciones.docx). El documento se conserva tal cual y solo se
 * escriben: el grado, la sección y el año de la matrícula, nombre del estudiante, NIE, la nota de cada período de cada materia, su promedio final
 * (cuando la materia ya tiene nota en todos los períodos del grado) y las inasistencias y llegadas
 * tarde por mes (con su total). En la firma del coordinador va el docente encargado del grado, con el
 * mismo formato que trae la plantilla. Todo lo demás queda en blanco para completarse a mano.
 * Varias libretas (toda una sección) se generan en un solo documento, una tras otra.
 *
 * Las celdas se ubican por su contenido (encabezados "MATERIA" y "MES", etiquetas "NOMBRE DEL ESTUDIANTE:"
 * y "NIE:", y el nombre de cada materia), así la plantilla puede reemplazarse sin tocar el código.
 */
class LibretaCalificaciones
{
    private const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

    private const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';

    private const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

    private const MESES = ['ENERO' => 1, 'FEBRERO' => 2, 'MARZO' => 3, 'ABRIL' => 4, 'MAYO' => 5, 'JUNIO' => 6,
        'JULIO' => 7, 'AGOSTO' => 8, 'SEPTIEMBRE' => 9, 'SETIEMBRE' => 9, 'OCTUBRE' => 10, 'NOVIEMBRE' => 11, 'DICIEMBRE' => 12];

    private const ORDINALES = [1 => 'PRIMER', 2 => 'SEGUNDO', 3 => 'TERCER', 4 => 'CUARTO', 5 => 'QUINTO',
        6 => 'SEXTO', 7 => 'SÉPTIMO', 8 => 'OCTAVO', 9 => 'NOVENO'];

    /** Formato de las celdas rellenadas: igual al de los nombres de materia de la plantilla. */
    private const FORMATO_CELDA = ['fuente' => 'Cambria', 'tamano' => 18, 'negrita' => false];

    private const FORMATO_DATO = ['fuente' => 'Arial', 'tamano' => 22, 'negrita' => false];

    public static function plantilla(): string
    {
        return resource_path('plantillas/libreta_calificaciones.docx');
    }

    /**
     * Datos del estudiante para la libreta del ciclo indicado (o del ciclo activo / más reciente).
     *
     * @return array{estudiante: object, id_ciclo: ?int, periodos: int, notas: array<string, array<int, float>>,
     *               finales: array<string, float>, meses: list<int>, inasistencias: array<int, int>,
     *               tardanzas: array<int, int>, coordinador: ?string,
     *               grado: ?string, seccion: ?string, anio: ?string}
     */
    public function datos(int $idEstudiante, ?int $idCiclo = null): array
    {
        $estudiante = DB::table('estudiantes')->where('id', $idEstudiante)->first(['id', 'nombres', 'apellidos', 'codigo_nie']);
        abort_if($estudiante === null, 404, 'Estudiante no encontrado.');

        $matricula = DB::table('matriculas')
            ->join('ciclos', 'ciclos.id', '=', 'matriculas.id_ciclo')
            ->join('secciones', 'secciones.id', '=', 'matriculas.id_seccion')
            ->join('grados', 'grados.id', '=', 'secciones.id_grado')
            ->where('matriculas.id_estudiante', $idEstudiante)
            ->when($idCiclo, fn ($q) => $q->where('matriculas.id_ciclo', $idCiclo))
            ->orderByDesc('ciclos.activo')->orderByDesc('ciclos.fecha_inicio')
            ->first(['matriculas.id', 'matriculas.id_ciclo', 'secciones.id_grado', 'secciones.nombre as seccion',
                'grados.nombre as grado', 'ciclos.fecha_inicio']);

        $datos = ['estudiante' => $estudiante, 'id_ciclo' => $matricula?->id_ciclo, 'periodos' => PeriodosAcademicos::POR_DEFECTO,
            'notas' => [], 'finales' => [], 'meses' => [], 'inasistencias' => [], 'tardanzas' => [],
            'coordinador' => null, 'grado' => $matricula?->grado, 'seccion' => $matricula?->seccion,
            'anio' => $matricula ? substr((string) $matricula->fecha_inicio, 0, 4) : null];
        if ($matricula === null) {
            return $datos;
        }
        $datos['periodos'] = PeriodosAcademicos::cantidad((int) $matricula->id_ciclo, (int) $matricula->id_grado);
        $encargado = DB::table('encargados_grado')
            ->join('docente', 'docente.id', '=', 'encargados_grado.id_docente')
            ->where('encargados_grado.id_ciclo', $matricula->id_ciclo)
            ->where('encargados_grado.id_grado', $matricula->id_grado)
            ->first(['docente.nombres', 'docente.apellidos']);
        $datos['coordinador'] = $encargado ? trim("{$encargado->nombres} {$encargado->apellidos}") : null;

        // Nota del período = promedio ponderado de sus evaluaciones: Σ(nota × ponderación) / Σ ponderación
        // (el mismo cálculo de la boleta en pantalla), redondeado a un decimal como se imprime.
        // Con la recuperación: el examen cuenta con su nota promediada (vista calificaciones_efectivas).
        $promedios = DB::table('calificaciones_efectivas as calificaciones')
            ->join('evaluaciones', 'evaluaciones.id', '=', 'calificaciones.id_evaluacion')
            ->join('asignaciones_cursos', 'asignaciones_cursos.id', '=', 'evaluaciones.id_asignacion_curso')
            ->join('asignaturas', 'asignaturas.id', '=', 'asignaciones_cursos.id_asignatura')
            ->where('calificaciones.id_matricula', $matricula->id)
            ->groupBy('asignaturas.nombre', 'evaluaciones.periodo')
            ->havingRaw('sum(evaluaciones.ponderacion) > 0')
            ->selectRaw('asignaturas.nombre as asignatura, evaluaciones.periodo,
                round(sum(calificaciones.nota * evaluaciones.ponderacion) / sum(evaluaciones.ponderacion), 2) as promedio')
            ->get();
        foreach ($promedios as $p) {
            $datos['notas'][self::normalizar($p->asignatura)][(int) $p->periodo] = round((float) $p->promedio, 1);
        }

        // Promedio final: solo si la materia ya tiene nota en todos los períodos del grado. Es el promedio de
        // las notas de período tal como se imprimen (con un decimal), igual que en la boleta en pantalla.
        foreach ($datos['notas'] as $materia => $porPeriodo) {
            $completas = array_intersect_key($porPeriodo, array_flip(range(1, $datos['periodos'])));
            if (count($completas) === $datos['periodos']) {
                $datos['finales'][$materia] = round(array_sum($completas) / count($completas), 1);
            }
        }

        // Meses en los que se tomó asistencia: solo en esos se escribe el conteo (aunque sea 0); los demás
        // (p. ej. los que aún no llegan) quedan en blanco.
        $datos['meses'] = DB::table('asistencias')->where('id_matricula', $matricula->id)
            ->selectRaw('distinct extract(month from fecha)::int as mes')->pluck('mes')->map(fn ($m) => (int) $m)->all();

        // La asistencia se toma por clase; se cuentan DÍAS: un día con una ausencia (o tardanza) en
        // cualquier clase cuenta una vez.
        $dias = DB::table('asistencias')
            ->where('id_matricula', $matricula->id)
            ->whereIn('estado', ['Ausente', 'Tardanza'])
            ->groupBy('estado', DB::raw('extract(month from fecha)'))
            ->selectRaw('estado, extract(month from fecha)::int as mes, count(distinct fecha) as dias')
            ->get();
        foreach ($dias as $d) {
            $datos[$d->estado === 'Ausente' ? 'inasistencias' : 'tardanzas'][(int) $d->mes] = (int) $d->dias;
        }

        return $datos;
    }

    /** Genera el .docx y devuelve la ruta de un archivo temporal (quien lo envía debe borrarlo). */
    public function generar(int $idEstudiante, ?int $idCiclo = null): string
    {
        return $this->generarVarias([$idEstudiante], $idCiclo);
    }

    /**
     * Un solo .docx con la libreta de cada estudiante, en el orden recibido. Cada libreta conserva las
     * secciones de la plantilla (portada horizontal y notas vertical) y empieza en una página nueva.
     *
     * @param  list<int>  $estudiantes
     */
    public function generarVarias(array $estudiantes, ?int $idCiclo = null): string
    {
        $destino = tempnam(sys_get_temp_dir(), 'libreta').'.docx';
        if (! copy(self::plantilla(), $destino)) {
            throw new RuntimeException('No se pudo copiar la plantilla de la libreta.');
        }
        $zip = new ZipArchive;
        if ($zip->open($destino) !== true) {
            throw new RuntimeException('La plantilla de la libreta no es un documento de Word válido.');
        }
        $original = $zip->getFromName('word/document.xml');

        $salida = null;
        foreach (array_values($estudiantes) as $i => $idEstudiante) {
            $documento = new DOMDocument;
            $documento->preserveWhiteSpace = true;
            $documento->loadXML($original);
            $xpath = $this->xpath($documento);
            $this->llenar($xpath, $this->datos($idEstudiante, $idCiclo));
            if ($salida === null) {
                $salida = $documento;

                continue;
            }
            $this->volverUnicos($xpath, $i);
            $this->anexar($salida, $documento);
        }

        $zip->addFromString('word/document.xml', $salida->saveXML());
        $zip->close();

        return $destino;
    }

    private function llenar(DOMXPath $xpath, array $datos): void
    {
        $e = $datos['estudiante'];
        $this->escribirGradoYAnio($xpath, $datos['grado'], $datos['seccion'], $datos['anio']);
        $this->escribirTrasEtiqueta($xpath, 'NOMBRE DEL ESTUDIANTE:', trim("{$e->nombres} {$e->apellidos}"));
        $this->escribirTrasEtiqueta($xpath, 'NIE:', (string) $e->codigo_nie);
        $this->escribirNotas($xpath, $datos['notas'], $datos['finales']);
        $this->escribirAsistencia($xpath, $datos['meses'], $datos['inasistencias'], $datos['tardanzas']);
        $this->escribirCoordinador($xpath, $datos['coordinador']);
    }

    private function xpath(DOMDocument $documento): DOMXPath
    {
        $xpath = new DOMXPath($documento);
        $xpath->registerNamespace('w', self::W);
        $xpath->registerNamespace('w14', self::W14);
        $xpath->registerNamespace('wp', self::WP);

        return $xpath;
    }

    /**
     * Agrega el cuerpo de $libreta al final de $salida. La última sección del documento se define en el
     * sectPr final del cuerpo; para que la libreta anterior conserve su formato se cierra con una copia de
     * ese sectPr en su último párrafo (salto de sección a página nueva).
     */
    private function anexar(DOMDocument $salida, DOMDocument $libreta): void
    {
        $cuerpo = $salida->getElementsByTagNameNS(self::W, 'body')->item(0);
        $seccionFinal = $this->sectPrFinal($cuerpo);
        $ultimo = $seccionFinal->previousSibling;
        while ($ultimo !== null && ! $ultimo instanceof DOMElement) {
            $ultimo = $ultimo->previousSibling;
        }
        if (! $ultimo instanceof DOMElement || $ultimo->localName !== 'p') {
            $ultimo = $cuerpo->insertBefore($salida->createElementNS(self::W, 'w:p'), $seccionFinal);
        }
        $propiedades = null;
        foreach ($ultimo->childNodes as $hijo) {
            if ($hijo instanceof DOMElement && $hijo->localName === 'pPr') {
                $propiedades = $hijo;
            }
        }
        if ($propiedades === null) {
            $propiedades = $ultimo->insertBefore($salida->createElementNS(self::W, 'w:pPr'), $ultimo->firstChild);
        }
        $propiedades->appendChild($seccionFinal->cloneNode(true));

        $origen = $libreta->getElementsByTagNameNS(self::W, 'body')->item(0);
        $finalOrigen = $this->sectPrFinal($origen);
        foreach (iterator_to_array($origen->childNodes) as $nodo) {
            if ($nodo !== $finalOrigen) {
                $cuerpo->insertBefore($salida->importNode($nodo, true), $seccionFinal);
            }
        }
    }

    private function sectPrFinal(DOMElement $cuerpo): DOMElement
    {
        for ($nodo = $cuerpo->lastChild; $nodo !== null; $nodo = $nodo->previousSibling) {
            if ($nodo instanceof DOMElement && $nodo->localName === 'sectPr') {
                return $nodo;
            }
        }
        throw new RuntimeException('La plantilla de la libreta no tiene configuración de página.');
    }

    /** Word exige identificadores únicos de imágenes y párrafos: se ajustan en cada copia. */
    private function volverUnicos(DOMXPath $xpath, int $copia): void
    {
        foreach ($xpath->query('//wp:docPr') as $dibujo) {
            $dibujo->setAttribute('id', (string) ((int) $dibujo->getAttribute('id') + $copia * 1000));
        }
        foreach ($xpath->query('//*[@w14:paraId or @w14:textId]') as $parrafo) {
            $parrafo->removeAttributeNS(self::W14, 'paraId');
            $parrafo->removeAttributeNS(self::W14, 'textId');
        }
    }

    /**
     * Tabla de materias: columnas 1 a 4 = períodos 1 a 4 y la columna "PROMEDIO FINAL", que solo se llena
     * cuando la materia tiene nota en todos los períodos del grado.
     */
    private function escribirNotas(DOMXPath $xpath, array $notas, array $finales): void
    {
        $tabla = $this->tablaQueEmpiezaCon($xpath, 'MATERIA');
        $encabezados = $this->filas($xpath, $tabla, 0)[0];
        $columnaFinal = null;
        foreach ($encabezados as $i => $celda) {
            if (str_contains(strtoupper($this->texto($celda)), 'PROMEDIO')) {
                $columnaFinal = $i;
            }
        }
        foreach ($this->filas($xpath, $tabla, 1) as $celdas) {
            $materia = self::normalizar($this->texto($celdas[0]));
            for ($periodo = 1; $periodo <= 4 && isset($celdas[$periodo]) && $periodo !== $columnaFinal; $periodo++) {
                if (isset($notas[$materia][$periodo])) {
                    $this->escribir($celdas[$periodo], number_format($notas[$materia][$periodo], 1, '.', ''), self::FORMATO_CELDA);
                }
            }
            if ($columnaFinal !== null && isset($finales[$materia], $celdas[$columnaFinal])) {
                $this->escribir($celdas[$columnaFinal], number_format($finales[$materia], 1, '.', ''), self::FORMATO_CELDA);
            }
        }
    }

    /** Tabla por mes: filas "INASISTENCIA" y "LLEGADAS TARDE"; la última columna es el total. */
    private function escribirAsistencia(DOMXPath $xpath, array $meses, array $inasistencias, array $tardanzas): void
    {
        $tabla = $this->tablaQueEmpiezaCon($xpath, 'MES');
        $filas = $this->filas($xpath, $tabla, 0);
        $columnas = [];
        foreach ($filas[0] as $i => $celda) {
            $encabezado = strtoupper(self::normalizar($this->texto($celda)));
            if (isset(self::MESES[$encabezado])) {
                $columnas[$i] = self::MESES[$encabezado];
            } elseif ($encabezado === 'TOTAL') {
                $columnas[$i] = 'total';
            }
        }
        foreach (array_slice($filas, 1) as $celdas) {
            $rotulo = str_replace(' ', '', strtoupper(self::normalizar($this->texto($celdas[0]))));
            $conteo = match (true) {
                str_starts_with($rotulo, 'INASISTENCIA') => $inasistencias,
                str_starts_with($rotulo, 'LLEGADASTARDE') => $tardanzas,
                default => null,
            };
            if ($conteo === null) {
                continue;
            }
            foreach ($columnas as $i => $mes) {
                if (! isset($celdas[$i]) || ($mes !== 'total' && ! in_array($mes, $meses, true))) {
                    continue;
                }
                $valor = $mes === 'total' ? array_sum($conteo) : ($conteo[$mes] ?? 0);
                $this->escribir($celdas[$i], (string) $valor, self::FORMATO_CELDA);
            }
        }
    }

    /** Escribe en el párrafo vacío (con la línea para escribir) que sigue a la etiqueta. */
    private function escribirTrasEtiqueta(DOMXPath $xpath, string $etiqueta, string $valor): void
    {
        foreach ($xpath->query('//w:p') as $parrafo) {
            if (trim($this->texto($parrafo)) !== $etiqueta) {
                continue;
            }
            $siguiente = $parrafo->nextSibling;
            while ($siguiente !== null && ! ($siguiente instanceof DOMElement && $siguiente->localName === 'p')) {
                $siguiente = $siguiente->nextSibling;
            }
            if ($siguiente !== null && trim($this->texto($siguiente)) === '') {
                $this->agregarTexto($siguiente, $valor, self::FORMATO_DATO);
            }

            return;
        }
    }

    /**
     * Firma del coordinador: el nombre es el párrafo anterior al rótulo "COORDINADOR". Se cambia solo su
     * texto (en mayúsculas, como en la plantilla). Sin docente encargado queda en blanco para no imprimir
     * el nombre de otra persona.
     */
    private function escribirCoordinador(DOMXPath $xpath, ?string $nombre): void
    {
        foreach ($xpath->query('//w:p') as $rotulo) {
            if (strtoupper(trim($this->texto($rotulo))) !== 'COORDINADOR') {
                continue;
            }
            $this->reemplazarTexto($xpath, $xpath->query('./preceding-sibling::w:p[1]', $rotulo)->item(0), mb_strtoupper((string) $nombre));

            return;
        }
    }

    /**
     * Grado y sección de la portada (las dos líneas que siguen a "LIBRETA DE CALIFICACIONES") y todos los
     * "AÑO ####" del documento, según la matrícula. Sin matrícula quedan en blanco.
     */
    private function escribirGradoYAnio(DOMXPath $xpath, ?string $grado, ?string $seccion, ?string $anio): void
    {
        foreach ($xpath->query('//w:p') as $parrafo) {
            $texto = trim($this->texto($parrafo));
            if ($texto === 'LIBRETA DE CALIFICACIONES') {
                $lineas = $grado === null ? ['', ''] : self::lineasDeGrado($grado, (string) $seccion);
                foreach ($lineas as $i => $linea) {
                    $this->reemplazarTexto($xpath, $xpath->query('./following-sibling::w:p['.($i + 1).']', $parrafo)->item(0), $linea);
                }
            } elseif (preg_match('/^AÑO\s+\d{4}$/u', $texto)) {
                $this->reemplazarTexto($xpath, $parrafo, trim("AÑO {$anio}"));
            }
        }
    }

    /**
     * Las dos líneas de la portada con la redacción de la plantilla: "1 Bachillerato" → DE PRIMER AÑO DE /
     * BACHILLERATO GENERAL “B”; "1ro Básico" → DE PRIMER GRADO DE / EDUCACIÓN BÁSICA “A”; "Parvularia 6" →
     * DE EDUCACIÓN / PARVULARIA 6 “A”. Un grado con otro nombre se escribe tal como está registrado.
     *
     * @return array{string, string}
     */
    public static function lineasDeGrado(string $grado, string $seccion): array
    {
        $nombre = mb_strtoupper(trim($grado));
        $ordinal = preg_match('/^(\d+)/', $nombre, $n) ? (self::ORDINALES[(int) $n[1]] ?? null) : null;

        if ($ordinal && preg_match('/BACHILLERATO\s*(.*)$/u', $nombre, $b)) {
            return ["DE {$ordinal} AÑO DE", 'BACHILLERATO '.($b[1] !== '' ? $b[1] : 'GENERAL')." “{$seccion}”"];
        }
        if ($ordinal && preg_match('/B[ÁA]SIC[OA]$/u', $nombre)) {
            return ["DE {$ordinal} GRADO DE", "EDUCACIÓN BÁSICA “{$seccion}”"];
        }
        if (str_starts_with($nombre, 'PARVULARIA')) {
            return ['DE EDUCACIÓN', "{$nombre} “{$seccion}”"];
        }

        return ["DE {$nombre}", "SECCIÓN “{$seccion}”"];
    }

    /** Cambia el texto de un párrafo de la plantilla sin tocar su formato (queda en su primer fragmento). */
    private function reemplazarTexto(DOMXPath $xpath, ?DOMElement $parrafo, string $valor): void
    {
        if ($parrafo === null) {
            return;
        }
        foreach ($xpath->query('.//w:t', $parrafo) as $i => $texto) {
            $texto->textContent = $i === 0 ? $valor : '';
        }
    }

    private function tablaQueEmpiezaCon(DOMXPath $xpath, string $encabezado): DOMElement
    {
        foreach ($xpath->query('//w:tbl') as $tabla) {
            $primera = $xpath->query('./w:tr[1]/w:tc[1]', $tabla)->item(0);
            if ($primera && strtoupper(trim($this->texto($primera))) === $encabezado) {
                return $tabla;
            }
        }
        throw new RuntimeException("La plantilla de la libreta no tiene la tabla \"{$encabezado}\".");
    }

    /** Celdas de cada fila de la tabla a partir de la fila indicada. */
    private function filas(DOMXPath $xpath, DOMElement $tabla, int $desde): array
    {
        $filas = [];
        foreach ($xpath->query('./w:tr', $tabla) as $i => $fila) {
            if ($i >= $desde) {
                $filas[] = iterator_to_array($xpath->query('./w:tc', $fila));
            }
        }

        return $filas;
    }

    /** Escribe en una celda vacía, dentro de su primer párrafo (conserva su alineación y bordes). */
    private function escribir(DOMElement $celda, string $valor, array $formato): void
    {
        if (trim($this->texto($celda)) !== '') {
            return;
        }
        $parrafo = $celda->getElementsByTagNameNS(self::W, 'p')->item(0);
        if ($parrafo instanceof DOMElement) {
            $this->agregarTexto($parrafo, $valor, $formato);
        }
    }

    private function agregarTexto(DOMElement $parrafo, string $valor, array $formato): void
    {
        $doc = $parrafo->ownerDocument;
        $run = $doc->createElementNS(self::W, 'w:r');
        $propiedades = $doc->createElementNS(self::W, 'w:rPr');
        $fuente = $doc->createElementNS(self::W, 'w:rFonts');
        foreach (['ascii', 'eastAsia', 'hAnsi', 'cs'] as $atributo) {
            $fuente->setAttributeNS(self::W, "w:{$atributo}", $formato['fuente']);
        }
        $propiedades->appendChild($fuente);
        if ($formato['negrita']) {
            $propiedades->appendChild($doc->createElementNS(self::W, 'w:b'));
        }
        $color = $doc->createElementNS(self::W, 'w:color');
        $color->setAttributeNS(self::W, 'w:val', '000000');
        $propiedades->appendChild($color);
        foreach (['sz', 'szCs'] as $tamano) {
            $nodo = $doc->createElementNS(self::W, "w:{$tamano}");
            $nodo->setAttributeNS(self::W, 'w:val', (string) $formato['tamano']);
            $propiedades->appendChild($nodo);
        }
        $run->appendChild($propiedades);
        $texto = $doc->createElementNS(self::W, 'w:t');
        $texto->setAttribute('xml:space', 'preserve');
        $texto->appendChild($doc->createTextNode($valor));
        $run->appendChild($texto);
        $parrafo->appendChild($run);
    }

    private function texto(DOMElement $nodo): string
    {
        $texto = '';
        foreach ($nodo->getElementsByTagNameNS(self::W, 't') as $t) {
            $texto .= $t->textContent;
        }

        return $texto;
    }

    /** Sin tildes, minúsculas y espacios simples, para comparar nombres de materias y encabezados. */
    public static function normalizar(string $texto): string
    {
        $sinTildes = strtr(mb_strtolower(trim($texto)), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);

        return preg_replace('/\s+/', ' ', $sinTildes);
    }
}
