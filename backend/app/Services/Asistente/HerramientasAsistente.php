<?php

namespace App\Services\Asistente;

use App\Models\Usuario;
use App\Policies\Api\ResourcePolicy;
use App\Support\HoraEscolar;
use Carbon\Carbon;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\Expression;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Consultas de solo lectura que el asistente puede ejecutar.
 *
 * La IA nunca escribe SQL: solo elige una herramienta y sus argumentos (texto que se usa como parámetro).
 * Cada consulta parte de ResourcePolicy::consulta(), que aplica el mismo alcance que el resto de la API
 * (el docente solo ve sus clases y estudiantes), y una herramienta solo se ofrece si el rol puede leer
 * todas las tablas que usa.
 */
class HerramientasAsistente
{
    private const MAXIMO_FILAS = 30;

    private const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    private ?int $ciclo = null;

    public function __construct(private ResourcePolicy $politica) {}

    /** Definición de cada herramienta: descripción para la IA, parámetros y tablas que lee. */
    private function catalogo(): array
    {
        $texto = fn (string $descripcion) => ['type' => 'string', 'description' => $descripcion];
        $estudiante = $texto('Nombre, apellido o NIE del estudiante');
        $grado = $texto('Grado, por ejemplo "1ro Básico", "3ro" o "Parvularia"');
        $seccion = $texto('Letra de la sección, por ejemplo "A"');
        $asignatura = $texto('Nombre de la asignatura, por ejemplo "Precálculo"');
        $fecha = fn (string $que) => $texto($que.' en formato AAAA-MM-DD');

        return [
            'buscar_estudiantes' => [
                'descripcion' => 'Busca estudiantes por nombre o NIE y muestra su grado y sección del año actual. También lista los estudiantes de un grado o sección.',
                'parametros' => ['texto' => $texto('Nombre, apellido o NIE (opcional)'), 'grado' => $grado, 'seccion' => $seccion],
                'tablas' => ['estudiantes', 'matriculas', 'secciones', 'grados'],
            ],
            'contar_estudiantes' => [
                'descripcion' => 'Cuenta los estudiantes matriculados en el año actual por grado y sección.',
                'parametros' => ['grado' => $grado],
                'tablas' => ['matriculas', 'secciones', 'grados'],
            ],
            'notas_estudiante' => [
                'descripcion' => 'Promedios de un estudiante por asignatura y período en el año actual.',
                'parametros' => ['estudiante' => $estudiante, 'asignatura' => $asignatura],
                'requeridos' => ['estudiante'],
                'tablas' => ['estudiantes', 'matriculas', 'calificaciones', 'evaluaciones', 'asignaciones_cursos', 'asignaturas'],
            ],
            'asistencia_estudiante' => [
                'descripcion' => 'Resumen de asistencia de un estudiante por asignatura: presentes, tardanzas y ausencias.',
                'parametros' => ['estudiante' => $estudiante, 'desde' => $fecha('Fecha inicial'), 'hasta' => $fecha('Fecha final')],
                'requeridos' => ['estudiante'],
                'tablas' => ['estudiantes', 'matriculas', 'asistencias', 'asignaciones_cursos', 'asignaturas'],
            ],
            'estudiantes_en_riesgo' => [
                'descripcion' => 'Estudiantes con promedio bajo (menor que 5 por defecto) en alguna asignatura del año actual.',
                'parametros' => [
                    'grado' => $grado, 'asignatura' => $asignatura,
                    'nota_limite' => ['type' => 'number', 'description' => 'Promedio por debajo del cual se considera en riesgo (por defecto 5)'],
                ],
                'tablas' => ['calificaciones', 'evaluaciones', 'asignaciones_cursos', 'asignaturas', 'matriculas', 'estudiantes', 'secciones', 'grados'],
            ],
            'estudiantes_con_ausencias' => [
                'descripcion' => 'Estudiantes con más ausencias en el año actual, de mayor a menor.',
                'parametros' => ['grado' => $grado, 'desde' => $fecha('Fecha inicial'), 'hasta' => $fecha('Fecha final')],
                'tablas' => ['asistencias', 'matriculas', 'estudiantes', 'secciones', 'grados'],
            ],
            'clases' => [
                'descripcion' => 'Clases del año actual: qué asignatura da cada docente en cada grado y sección.',
                'parametros' => ['docente' => $texto('Nombre del docente'), 'grado' => $grado, 'asignatura' => $asignatura],
                'tablas' => ['asignaciones_cursos', 'asignaturas', 'secciones', 'grados', 'docente'],
            ],
            'docentes' => [
                'descripcion' => 'Lista de docentes con su teléfono y cuántas clases tienen este año.',
                'parametros' => ['texto' => $texto('Nombre o apellido del docente (opcional)')],
                'tablas' => ['docente', 'asignaciones_cursos'],
            ],
            'horario' => [
                'descripcion' => 'Horario de clases del año actual (días y horas) de un grado, sección, docente o asignatura.',
                'parametros' => [
                    'grado' => $grado, 'seccion' => $seccion, 'docente' => $texto('Nombre del docente'),
                    'dia' => $texto('Día de la semana, por ejemplo "Lunes"'), 'asignatura' => $asignatura,
                ],
                'tablas' => ['horarios', 'asignaciones_cursos', 'asignaturas', 'secciones', 'grados', 'docente'],
            ],
            'tareas' => [
                'descripcion' => 'Tareas publicadas con su fecha de entrega. Por defecto solo las que aún no vencen.',
                'parametros' => [
                    'grado' => $grado, 'asignatura' => $asignatura,
                    'incluir_vencidas' => ['type' => 'boolean', 'description' => 'true para incluir también tareas ya vencidas'],
                ],
                'tablas' => ['tareas', 'asignaciones_cursos', 'asignaturas', 'secciones', 'grados'],
            ],
            'cuentas_pendientes' => [
                'descripcion' => 'Cuotas y cobros pendientes de pago de los estudiantes, con su saldo y vencimiento.',
                'parametros' => [
                    'estudiante' => $texto('Nombre o NIE del estudiante (opcional)'),
                    'solo_vencidas' => ['type' => 'boolean', 'description' => 'true para mostrar solo las que ya vencieron'],
                ],
                'tablas' => ['cuentas_por_cobrar', 'estudiantes'],
            ],
            'resumen_pagos' => [
                'descripcion' => 'Total cobrado en pagos registrados en un rango de fechas (por defecto el mes actual) y saldo pendiente total.',
                'parametros' => ['desde' => $fecha('Fecha inicial'), 'hasta' => $fecha('Fecha final')],
                'tablas' => ['pagos', 'cuentas_por_cobrar'],
            ],
            'anuncios' => [
                'descripcion' => 'Últimos anuncios publicados para la comunidad escolar.',
                'parametros' => [],
                'tablas' => ['anuncios'],
            ],
            'encargados_grado' => [
                'descripcion' => 'Docente encargado (guía) de cada grado en el año actual.',
                'parametros' => ['grado' => $grado],
                'tablas' => ['encargados_grado', 'grados', 'docente'],
            ],
        ];
    }

    /**
     * Herramientas que el usuario puede usar: nombre => [descripcion, parametros, requeridos].
     *
     * @return array<string, array>
     */
    public function disponibles(Usuario $usuario): array
    {
        return array_filter($this->catalogo(), fn ($herramienta) => $this->permitida($usuario, $herramienta));
    }

    /**
     * Ejecuta una herramienta. Devuelve ['titulo', 'columnas', 'filas', 'total', 'nota'].
     * Un nombre desconocido o sin permiso no ejecuta nada.
     */
    public function ejecutar(Usuario $usuario, string $nombre, array $argumentos): array
    {
        $herramienta = $this->catalogo()[$nombre] ?? null;
        if ($herramienta === null || ! $this->permitida($usuario, $herramienta)) {
            return $this->aviso('Esa consulta no está disponible para su rol.');
        }
        // Los modelos pequeños a veces rellenan argumentos con "ninguno", "todos", etc.: se descartan.
        $vacios = ['', 'ninguno', 'ninguna', 'none', 'null', 'todos', 'todas', 'cualquiera', 'n/a', '-', 'no', 'sin especificar'];
        $argumentos = array_filter(array_map(
            fn ($valor) => is_string($valor) ? mb_substr(trim($valor), 0, 80) : $valor,
            array_intersect_key($argumentos, $herramienta['parametros'])
        ), fn ($valor) => ! is_string($valor) || ! in_array($this->normalizar($valor), $vacios, true));

        return $this->{lcfirst(str_replace('_', '', ucwords($nombre, '_')))}($usuario, $argumentos);
    }

    private function permitida(Usuario $usuario, array $herramienta): bool
    {
        try {
            foreach ($herramienta['tablas'] as $tabla) {
                $this->politica->autorizar($usuario, $tabla, 'R');
            }
        } catch (HttpException) {
            return false;
        }

        return true;
    }

    // ---------------------------------------------------------------- Herramientas

    private function buscarEstudiantes(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'estudiantes')
            ->leftJoin('matriculas as m', fn ($j) => $j->on('m.id_estudiante', '=', 'estudiantes.id')->where('m.id_ciclo', $this->ciclo()))
            ->leftJoin('secciones as s', 's.id', '=', 'm.id_seccion')
            ->leftJoin('grados as g', 'g.id', '=', 's.id_grado');
        $this->filtrarPersona($q, $a['texto'] ?? '', ['estudiantes.nombres', 'estudiantes.apellidos'], 'estudiantes.codigo_nie');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarSeccion($q, $a['seccion'] ?? '', 's.nombre');

        return $this->tabla('Estudiantes', ['Estudiante', 'NIE', 'Grado', 'Sección', 'Activo'], $q,
            ['estudiantes.apellidos', 'estudiantes.nombres', 'estudiantes.codigo_nie', 'g.nombre as grado', 's.nombre as seccion', 'estudiantes.activo'],
            fn ($r) => [$r->apellidos.', '.$r->nombres, $r->codigo_nie, $r->grado ?? 'Sin matrícula este año', $r->seccion ?? '—', $r->activo ? 'Sí' : 'No'],
            ['g.id', 's.nombre', 'estudiantes.apellidos'],
            nota: fn ($f, $total) => $total === 1 ? "Encontré a {$f[0][0]}, NIE {$f[0][1]}, de {$f[0][2]} sección {$f[0][3]}."
                : "Encontré {$total} estudiantes.");
    }

    private function contarEstudiantes(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'matriculas')->where('matriculas.id_ciclo', $this->ciclo())
            ->join('secciones as s', 's.id', '=', 'matriculas.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $filas = $q->groupBy('g.id', 'g.nombre', 's.nombre')->orderBy('g.id')->orderBy('s.nombre')
            ->selectRaw('g.nombre as grado, s.nombre as seccion, count(*) as total')->get();

        return $this->resultado('Estudiantes matriculados este año', ['Grado', 'Sección', 'Estudiantes'],
            $filas->map(fn ($r) => [$r->grado, trim($r->seccion), (int) $r->total])->all(),
            nota: 'Hay '.$filas->sum('total').' estudiantes matriculados este año en '.$filas->count().' '.($filas->count() === 1 ? 'sección' : 'secciones').'.');
    }

    private function notasEstudiante(Usuario $u, array $a): array
    {
        [$estudiante, $error] = $this->unEstudiante($u, $a['estudiante'] ?? '');
        if ($error) {
            return $error;
        }
        // calificaciones_efectivas: sin las notas de recuperación y con el examen ya promediado con ella.
        $q = $this->politica->consulta($u, 'calificaciones')
            ->join('calificaciones_efectivas as ce', 'ce.id', '=', 'calificaciones.id')
            ->join('evaluaciones as e', 'e.id', '=', 'calificaciones.id_evaluacion')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'e.id_asignacion_curso')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->join('matriculas as m', 'm.id', '=', 'calificaciones.id_matricula')
            ->where('m.id_estudiante', $estudiante->id)->where('m.id_ciclo', $this->ciclo())
            ->whereNotNull('calificaciones.nota');
        $this->filtrarTexto($q, $a['asignatura'] ?? '', 'a.nombre');
        $filas = $q->groupBy('a.nombre', 'e.periodo')
            ->selectRaw('a.nombre as asignatura, e.periodo, sum(ce.nota * e.ponderacion) as puntos, sum(e.ponderacion) as pesos')
            ->get();
        $nombre = $estudiante->nombres.' '.$estudiante->apellidos;
        if ($filas->isEmpty()) {
            return $this->aviso("No hay calificaciones registradas este año para {$nombre} que usted pueda consultar.");
        }
        $periodos = $filas->pluck('periodo')->unique()->sort()->values();
        $resultado = $filas->groupBy('asignatura')->sortKeys()->map(function (Collection $notas, string $materia) use ($periodos) {
            $porPeriodo = $notas->keyBy('periodo');
            $celdas = $periodos->map(fn ($p) => isset($porPeriodo[$p]) ? round($porPeriodo[$p]->puntos / $porPeriodo[$p]->pesos, 2) : '—');

            return [$materia, ...$celdas, round($notas->sum('puntos') / $notas->sum('pesos'), 2)];
        })->values()->all();

        $finales = collect($resultado)->mapWithKeys(fn ($fila) => [$fila[0] => end($fila)]);
        $riesgo = $finales->filter(fn ($p) => $p < 5)->keys();
        $nota = "Promedio general de {$nombre}: ".round($finales->avg(), 2).'. '
            .($finales->count() > 1 ? 'Su mejor asignatura es '.$finales->sortDesc()->keys()->first().' ('.$finales->max().') y la más baja '
                .$finales->sort()->keys()->first().' ('.$finales->min().'). ' : '')
            .($riesgo->isEmpty() ? 'No tiene asignaturas en riesgo (menor que 5).' : 'En riesgo (menor que 5): '.$riesgo->implode(', ').'.');

        return $this->resultado("Notas de {$nombre}", ['Asignatura', ...$periodos->map(fn ($p) => "Período {$p}"), 'Promedio'],
            $resultado, nota: $nota);
    }

    private function asistenciaEstudiante(Usuario $u, array $a): array
    {
        [$estudiante, $error] = $this->unEstudiante($u, $a['estudiante'] ?? '');
        if ($error) {
            return $error;
        }
        $q = $this->politica->consulta($u, 'asistencias')
            ->join('matriculas as m', 'm.id', '=', 'asistencias.id_matricula')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'asistencias.id_asignacion_curso')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->where('m.id_estudiante', $estudiante->id)->where('m.id_ciclo', $this->ciclo());
        $this->filtrarFechas($q, 'asistencias.fecha', $a);
        $filas = $q->groupBy('a.nombre')->orderBy('a.nombre')->selectRaw("a.nombre as asignatura,
            sum(case when asistencias.estado = 'Presente' then 1 else 0 end) as presente,
            sum(case when asistencias.estado = 'Tardanza' then 1 else 0 end) as tardanza,
            sum(case when asistencias.estado = 'Ausente' then 1 else 0 end) as ausente, count(*) as total")->get();
        $nombre = $estudiante->nombres.' '.$estudiante->apellidos;
        if ($filas->isEmpty()) {
            return $this->aviso("No hay asistencia registrada para {$nombre} en ese período que usted pueda consultar.");
        }
        $porcentaje = fn ($p, $t, $total) => $total > 0 ? round(($p + $t) * 100 / $total, 1).' %' : '—';

        return $this->resultado("Asistencia de {$nombre}", ['Asignatura', 'Presente', 'Tardanza', 'Ausente', 'Asistencia'],
            $filas->map(fn ($r) => [$r->asignatura, (int) $r->presente, (int) $r->tardanza, (int) $r->ausente,
                $porcentaje($r->presente, $r->tardanza, $r->total)])->all(),
            nota: "Asistencia de {$nombre}: ".$this->cantidad($filas->sum('presente'), 'presente', 'presentes').', '
                .$this->cantidad($filas->sum('tardanza'), 'tardanza', 'tardanzas').' y '
                .$this->cantidad($filas->sum('ausente'), 'ausencia', 'ausencias').' ('
                .$porcentaje($filas->sum('presente'), $filas->sum('tardanza'), $filas->sum('total')).' de asistencia).');
    }

    private function estudiantesEnRiesgo(Usuario $u, array $a): array
    {
        $limite = is_numeric($a['nota_limite'] ?? null) ? min(max((float) $a['nota_limite'], 0), 10) : 5.0;
        // calificaciones_efectivas: sin las notas de recuperación y con el examen ya promediado con ella.
        $q = $this->politica->consulta($u, 'calificaciones')
            ->join('calificaciones_efectivas as ce', 'ce.id', '=', 'calificaciones.id')
            ->join('evaluaciones as e', 'e.id', '=', 'calificaciones.id_evaluacion')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'e.id_asignacion_curso')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->join('matriculas as m', 'm.id', '=', 'calificaciones.id_matricula')
            ->join('estudiantes as est', 'est.id', '=', 'm.id_estudiante')
            ->join('secciones as s', 's.id', '=', 'm.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('ac.id_ciclo', $this->ciclo())->whereNotNull('calificaciones.nota');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarTexto($q, $a['asignatura'] ?? '', 'a.nombre');
        $promedio = 'sum(ce.nota * e.ponderacion) / nullif(sum(e.ponderacion), 0)';
        $q->groupBy('est.id', 'est.nombres', 'est.apellidos', 'g.id', 'g.nombre', 's.nombre', 'a.nombre')
            ->havingRaw("{$promedio} < ?", [$limite]);

        return $this->tabla("Estudiantes con promedio menor que {$limite}", ['Estudiante', 'Grado', 'Sección', 'Asignatura', 'Promedio'], $q,
            [DB::raw("est.apellidos || ', ' || est.nombres as estudiante"), 'g.nombre as grado', 's.nombre as seccion', 'a.nombre as asignatura', DB::raw("round({$promedio}, 2) as promedio")],
            fn ($r) => [$r->estudiante, $r->grado, trim($r->seccion), $r->asignatura, (float) $r->promedio],
            [DB::raw('promedio'), 'est.apellidos'], agrupada: true,
            vacio: "Ningún estudiante tiene promedio menor que {$limite} con esos criterios entre los datos que usted puede consultar.",
            nota: fn ($f, $total) => "Hay {$total} ".($total === 1 ? 'caso' : 'casos')." de estudiantes con promedio menor que {$limite} en una asignatura. "
                ."El más bajo es {$f[0][0]} ({$f[0][1]} {$f[0][2]}) en {$f[0][3]}, con {$f[0][4]}.");
    }

    private function estudiantesConAusencias(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'asistencias')
            ->join('matriculas as m', 'm.id', '=', 'asistencias.id_matricula')
            ->join('estudiantes as est', 'est.id', '=', 'm.id_estudiante')
            ->join('secciones as s', 's.id', '=', 'm.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('m.id_ciclo', $this->ciclo())->where('asistencias.estado', 'Ausente');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarFechas($q, 'asistencias.fecha', $a);
        $q->groupBy('est.id', 'est.nombres', 'est.apellidos', 'g.id', 'g.nombre', 's.nombre');

        return $this->tabla('Estudiantes con más ausencias', ['Estudiante', 'Grado', 'Sección', 'Ausencias'], $q,
            [DB::raw("est.apellidos || ', ' || est.nombres as estudiante"), 'g.nombre as grado', 's.nombre as seccion', DB::raw('count(*) as ausencias')],
            fn ($r) => [$r->estudiante, $r->grado, trim($r->seccion), (int) $r->ausencias],
            [DB::raw('ausencias desc'), 'est.apellidos'], agrupada: true,
            vacio: 'No hay ausencias registradas con esos criterios entre los datos que usted puede consultar.',
            nota: fn ($f, $total) => "{$f[0][0]} ({$f[0][1]} {$f[0][2]}) es quien tiene más ausencias: {$f[0][3]}. "
                ."En total, {$total} ".($total === 1 ? 'estudiante tiene' : 'estudiantes tienen').' al menos una ausencia.');
    }

    private function clases(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'asignaciones_cursos')->where('asignaciones_cursos.id_ciclo', $this->ciclo())
            ->join('asignaturas as a', 'a.id', '=', 'asignaciones_cursos.id_asignatura')
            ->join('secciones as s', 's.id', '=', 'asignaciones_cursos.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->leftJoin('docente as d', 'd.id', '=', 'asignaciones_cursos.id_docente');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarTexto($q, $a['asignatura'] ?? '', 'a.nombre');
        $this->filtrarPersona($q, $a['docente'] ?? '', ['d.nombres', 'd.apellidos']);

        return $this->tabla('Clases del año actual', ['Asignatura', 'Grado', 'Sección', 'Docente'], $q,
            ['a.nombre as asignatura', 'g.nombre as grado', 's.nombre as seccion', 'd.nombres', 'd.apellidos'],
            fn ($r) => [$r->asignatura, $r->grado, trim($r->seccion), $r->nombres ? $r->nombres.' '.$r->apellidos : 'Sin asignar'],
            ['g.id', 's.nombre', 'a.nombre'],
            nota: fn ($f, $total) => "Hay {$total} ".($total === 1 ? 'clase asignada' : 'clases asignadas').' este año con esos criterios.');
    }

    private function docentes(Usuario $u, array $a): array
    {
        $ciclo = $this->ciclo();
        $q = $this->politica->consulta($u, 'docente');
        $this->filtrarPersona($q, $a['texto'] ?? '', ['docente.nombres', 'docente.apellidos']);

        return $this->tabla('Docentes', ['Docente', 'Teléfono', 'Activo', 'Clases este año'], $q,
            ['docente.nombres', 'docente.apellidos', 'docente.telefono', 'docente.activo',
                DB::raw("(select count(*) from asignaciones_cursos ac where ac.id_docente = docente.id and ac.id_ciclo = {$ciclo}) as clases")],
            fn ($r) => [$r->nombres.' '.$r->apellidos, $r->telefono ?? '—', $r->activo ? 'Sí' : 'No', (int) $r->clases],
            ['docente.apellidos', 'docente.nombres'],
            nota: fn ($f, $total) => "Encontré {$total} ".($total === 1 ? 'docente' : 'docentes').'.');
    }

    private function horario(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'horarios')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'horarios.id_asignacion_curso')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->join('secciones as s', 's.id', '=', 'ac.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->leftJoin('docente as d', 'd.id', '=', 'ac.id_docente')
            ->where('ac.id_ciclo', $this->ciclo());
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarSeccion($q, $a['seccion'] ?? '', 's.nombre');
        $this->filtrarPersona($q, $a['docente'] ?? '', ['d.nombres', 'd.apellidos']);
        $this->filtrarTexto($q, $a['asignatura'] ?? '', 'a.nombre');
        $dia = $this->dia($a['dia'] ?? '');
        if ($dia !== null) {
            $q->where('horarios.dia_semana', $dia);
        }
        $orden = DB::raw("array_position(array['".implode("','", self::DIAS)."']::varchar[], horarios.dia_semana::varchar)");

        return $this->tabla('Horario', ['Día', 'Hora', 'Asignatura', 'Grado', 'Sección', 'Docente'], $q,
            ['horarios.dia_semana', 'horarios.hora_inicio', 'horarios.hora_fin', 'a.nombre as asignatura', 'g.nombre as grado', 's.nombre as seccion', 'd.nombres', 'd.apellidos'],
            fn ($r) => [$r->dia_semana, substr($r->hora_inicio, 0, 5).'–'.substr($r->hora_fin, 0, 5), $r->asignatura, $r->grado, trim($r->seccion),
                $r->nombres ? $r->nombres.' '.$r->apellidos : '—'],
            [$orden, 'horarios.hora_inicio', 'g.id', 's.nombre'], maximo: 60,
            nota: fn ($f, $total) => "El horario tiene {$total} ".($total === 1 ? 'bloque' : 'bloques')." de clase; el primero es {$f[0][2]} el {$f[0][0]} de {$f[0][1]}.");
    }

    private function tareas(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'tareas')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'tareas.id_asignacion_curso')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->join('secciones as s', 's.id', '=', 'ac.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('ac.id_ciclo', $this->ciclo());
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }
        $this->filtrarTexto($q, $a['asignatura'] ?? '', 'a.nombre');
        $vencidas = filter_var($a['incluir_vencidas'] ?? false, FILTER_VALIDATE_BOOLEAN);
        if (! $vencidas) {
            $q->where('tareas.fecha_entrega', '>=', HoraEscolar::ahora());
        }

        return $this->tabla($vencidas ? 'Tareas' : 'Tareas por entregar', ['Tarea', 'Asignatura', 'Grado', 'Sección', 'Entrega', 'Estado'], $q,
            ['tareas.titulo', 'a.nombre as asignatura', 'g.nombre as grado', 's.nombre as seccion', 'tareas.fecha_entrega', 'tareas.estado'],
            fn ($r) => [$r->titulo, $r->asignatura, $r->grado, trim($r->seccion), Carbon::parse($r->fecha_entrega)->format('d/m/Y H:i'), $r->estado],
            [$vencidas ? DB::raw('tareas.fecha_entrega desc') : 'tareas.fecha_entrega'],
            vacio: $vencidas ? null : 'No hay tareas pendientes de entrega con esos criterios: las publicadas ya vencieron. '
                .'Si desea verlas, pregunte por todas las tareas, incluidas las vencidas.',
            nota: fn ($f, $total) => $vencidas
                ? "Encontré {$total} ".($total === 1 ? 'tarea' : 'tareas').'.'
                : "Hay {$total} ".($total === 1 ? 'tarea' : 'tareas')." por entregar. La próxima es «{$f[0][0]}» de {$f[0][1]} ({$f[0][2]} {$f[0][3]}), para el {$f[0][4]}.");
    }

    private function cuentasPendientes(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'cuentas_por_cobrar')
            ->join('estudiantes as est', 'est.id', '=', 'cuentas_por_cobrar.id_estudiante')
            ->where('cuentas_por_cobrar.estado', '<>', 'pagado')->where('cuentas_por_cobrar.saldo_pendiente', '>', 0);
        $this->filtrarPersona($q, $a['estudiante'] ?? '', ['est.nombres', 'est.apellidos'], 'est.codigo_nie');
        $soloVencidas = filter_var($a['solo_vencidas'] ?? false, FILTER_VALIDATE_BOOLEAN);
        if ($soloVencidas) {
            $q->where('cuentas_por_cobrar.fecha_vencimiento', '<', HoraEscolar::hoy());
        }
        $totales = (clone $q)->selectRaw('count(*) as cuentas, coalesce(sum(cuentas_por_cobrar.saldo_pendiente), 0) as saldo, count(distinct est.id) as estudiantes')->first();

        return $this->tabla($soloVencidas ? 'Cuentas vencidas' : 'Cuentas pendientes', ['Estudiante', 'Concepto', 'Saldo', 'Vence', 'Estado'], $q,
            [DB::raw("est.apellidos || ', ' || est.nombres as estudiante"), 'cuentas_por_cobrar.concepto', 'cuentas_por_cobrar.saldo_pendiente',
                'cuentas_por_cobrar.fecha_vencimiento'],
            fn ($r) => [$r->estudiante, $r->concepto, $this->dinero($r->saldo_pendiente), Carbon::parse($r->fecha_vencimiento)->format('d/m/Y'),
                $r->fecha_vencimiento < HoraEscolar::hoy() ? 'Vencida' : 'Pendiente'],
            ['cuentas_por_cobrar.fecha_vencimiento', 'est.apellidos'],
            nota: "Hay {$totales->cuentas} ".($soloVencidas ? 'cuentas vencidas' : 'cuentas pendientes')." de {$totales->estudiantes} estudiantes, "
                ."con un saldo total de {$this->dinero($totales->saldo)}.");
    }

    private function resumenPagos(Usuario $u, array $a): array
    {
        $desde = $this->fecha($a['desde'] ?? null) ?? Carbon::parse(HoraEscolar::hoy())->startOfMonth();
        $hasta = $this->fecha($a['hasta'] ?? null) ?? Carbon::parse(HoraEscolar::hoy());
        $pagos = $this->politica->consulta($u, 'pagos')->whereBetween('pagos.fecha_pago', [$desde->toDateString(), $hasta->toDateString()])
            ->selectRaw('count(*) as cantidad, coalesce(sum(pagos.monto_pago), 0) as total')->first();
        $pendiente = $this->politica->consulta($u, 'cuentas_por_cobrar')->where('cuentas_por_cobrar.estado', '<>', 'pagado')
            ->selectRaw('coalesce(sum(saldo_pendiente), 0) as saldo, coalesce(sum(case when fecha_vencimiento < ? then saldo_pendiente else 0 end), 0) as vencido', [HoraEscolar::hoy()])
            ->first();

        $nota = "Del {$desde->format('d/m/Y')} al {$hasta->format('d/m/Y')} se registraron {$pagos->cantidad} pagos por "
            .$this->dinero($pagos->total).'. El saldo pendiente total es '.$this->dinero($pendiente->saldo)
            .', de los cuales '.$this->dinero($pendiente->vencido).' ya vencieron.';

        return $this->resultado('Resumen de pagos', ['Concepto', 'Valor'], nota: $nota, filas: [
            ['Período', $desde->format('d/m/Y').' – '.$hasta->format('d/m/Y')],
            ['Pagos registrados', (int) $pagos->cantidad],
            ['Total cobrado', $this->dinero($pagos->total)],
            ['Saldo pendiente total (hoy)', $this->dinero($pendiente->saldo)],
            ['De ese saldo, ya vencido', $this->dinero($pendiente->vencido)],
        ]);
    }

    private function anuncios(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'anuncios');

        return $this->tabla('Últimos anuncios', ['Título', 'Publicado', 'Contenido'], $q,
            ['anuncios.titulo', 'anuncios.fecha_publicacion', 'anuncios.contenido'],
            fn ($r) => [$r->titulo, $r->fecha_publicacion ? Carbon::parse($r->fecha_publicacion)->format('d/m/Y') : '—', mb_strimwidth((string) $r->contenido, 0, 160, '…')],
            [DB::raw('anuncios.fecha_publicacion desc nulls last')], maximo: 5,
            nota: fn ($f) => "El anuncio más reciente es «{$f[0][0]}», publicado el {$f[0][1]}.");
    }

    private function encargadosGrado(Usuario $u, array $a): array
    {
        $q = $this->politica->consulta($u, 'encargados_grado')->where('encargados_grado.id_ciclo', $this->ciclo())
            ->join('grados as g', 'g.id', '=', 'encargados_grado.id_grado')
            ->join('docente as d', 'd.id', '=', 'encargados_grado.id_docente');
        if (! $this->filtrarGrado($q, $a['grado'] ?? '', 'g.id')) {
            return $this->gradoNoEncontrado($a['grado']);
        }

        return $this->tabla('Docentes encargados de grado', ['Grado', 'Docente encargado'], $q,
            ['g.nombre as grado', 'd.nombres', 'd.apellidos'], fn ($r) => [$r->grado, $r->nombres.' '.$r->apellidos], ['g.id'],
            nota: fn ($f, $total) => $total === 1 ? "El docente encargado de {$f[0][0]} es {$f[0][1]}." : "Hay {$total} grados con docente encargado este año.");
    }

    // ---------------------------------------------------------------- Apoyo

    private function ciclo(): int
    {
        return $this->ciclo ??= (int) (DB::table('ciclos')->where('activo', true)->orderByDesc('fecha_inicio')->value('id')
            ?? DB::table('ciclos')->max('id') ?? 0);
    }

    /** Un único estudiante visible para el usuario; si hay varios o ninguno devuelve un aviso. */
    private function unEstudiante(Usuario $u, string $texto): array
    {
        if ($texto === '') {
            return [null, $this->aviso('Indique el nombre o NIE del estudiante.')];
        }
        $q = $this->politica->consulta($u, 'estudiantes');
        $this->filtrarPersona($q, $texto, ['estudiantes.nombres', 'estudiantes.apellidos'], 'estudiantes.codigo_nie');
        $encontrados = $q->orderBy('estudiantes.apellidos')->limit(11)->get(['estudiantes.id', 'estudiantes.nombres', 'estudiantes.apellidos', 'estudiantes.codigo_nie']);
        if ($encontrados->isEmpty()) {
            return [null, $this->aviso("No encontré ningún estudiante que coincida con \"{$texto}\" entre los que usted puede consultar.")];
        }
        if ($encontrados->count() > 1) {
            return [null, $this->resultado("Hay varios estudiantes que coinciden con \"{$texto}\"", ['Estudiante', 'NIE'],
                $encontrados->take(10)->map(fn ($e) => [$e->nombres.' '.$e->apellidos, $e->codigo_nie])->all(),
                nota: 'Pida al usuario que indique el nombre completo o el NIE.')];
        }

        return [$encontrados->first(), null];
    }

    /** Cada palabra debe aparecer en el nombre completo (sin distinguir tildes ni mayúsculas) o ser el código exacto. */
    private function filtrarPersona(Builder $q, string $texto, array $columnas, ?string $codigo = null): void
    {
        $palabras = array_filter(preg_split('/\s+/', $this->normalizar($texto)), fn ($p) => mb_strlen($p) > 1);
        if ($palabras === []) {
            return;
        }
        $completo = $this->sinTildes("concat_ws(' ', ".implode(', ', $columnas).')');
        $q->where(function ($w) use ($palabras, $completo, $codigo, $texto) {
            $w->where(function ($todas) use ($palabras, $completo) {
                foreach ($palabras as $palabra) {
                    $todas->whereRaw("{$completo} like ?", ['%'.$palabra.'%']);
                }
            });
            if ($codigo) {
                $w->orWhere($codigo, trim($texto));
            }
        });
    }

    private function filtrarTexto(Builder $q, string $texto, string $columna): void
    {
        $texto = $this->normalizar($texto);
        if ($texto !== '') {
            $q->whereRaw($this->sinTildes($columna).' like ?', ['%'.$texto.'%']);
        }
    }

    private function filtrarSeccion(Builder $q, string $seccion, string $columna): void
    {
        if (preg_match('/\b([a-z])\s*$/i', trim($seccion), $m)) {
            $q->whereRaw("trim({$columna}) = ?", [mb_strtoupper($m[1])]);
        }
    }

    private function filtrarFechas(Builder $q, string $columna, array $a): void
    {
        if ($desde = $this->fecha($a['desde'] ?? null)) {
            $q->whereDate($columna, '>=', $desde);
        }
        if ($hasta = $this->fecha($a['hasta'] ?? null)) {
            $q->whereDate($columna, '<=', $hasta);
        }
    }

    /** Acepta "1ro Básico", "primero", "1", "1er grado", "parvularia"... Devuelve false si no reconoce el grado. */
    private function filtrarGrado(Builder $q, string $texto, string $columna): bool
    {
        $texto = $this->normalizar($texto);
        if ($texto === '') {
            return true;
        }
        $ordinales = ['primer' => 1, 'segundo' => 2, 'tercer' => 3, 'cuarto' => 4, 'quinto' => 5, 'sexto' => 6, 'septimo' => 7, 'octavo' => 8, 'noveno' => 9];
        $numero = null;
        if (preg_match('/\d+/', $texto, $m)) {
            $numero = (int) $m[0];
        } else {
            foreach ($ordinales as $palabra => $valor) {
                if (str_contains($texto, $palabra)) {
                    $numero = $valor;
                }
            }
        }
        $ids = DB::table('grados')->get(['id', 'nombre'])->filter(function ($g) use ($texto, $numero) {
            $nombre = $this->normalizar($g->nombre);
            if (preg_match('/parvul|kinder|prepa/', $texto)) {
                return str_contains($nombre, 'parvul');
            }

            return $numero !== null ? preg_match('/^'.$numero.'\D/', $nombre) === 1 : str_contains($nombre, $texto);
        })->pluck('id');
        if ($ids->isEmpty()) {
            return false;
        }
        $q->whereIn($columna, $ids);

        return true;
    }

    private function gradoNoEncontrado(string $grado): array
    {
        $nombres = DB::table('grados')->orderBy('id')->pluck('nombre')->implode(', ');

        return $this->aviso("No reconozco el grado \"{$grado}\". Los grados son: {$nombres}.");
    }

    private function dia(string $texto): ?string
    {
        $texto = $this->normalizar($texto);
        foreach (self::DIAS as $dia) {
            if ($texto !== '' && str_starts_with($this->normalizar($dia), mb_substr($texto, 0, 3))) {
                return $dia;
            }
        }

        return null;
    }

    private function fecha(mixed $valor): ?Carbon
    {
        if (! is_string($valor) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $valor)) {
            return null;
        }
        try {
            return Carbon::createFromFormat('Y-m-d', $valor)->startOfDay();
        } catch (\Throwable) {
            return null;
        }
    }

    private function normalizar(string $texto): string
    {
        $texto = mb_strtolower(trim($texto));

        return strtr($texto, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n', '%' => '', '_' => '']);
    }

    private function sinTildes(string $expresion): string
    {
        return "translate(lower({$expresion}), 'áéíóúüñ', 'aeiouun')";
    }

    private function cantidad(int|float|string $numero, string $singular, string $plural): string
    {
        return ((int) $numero).' '.((int) $numero === 1 ? $singular : $plural);
    }

    private function dinero(mixed $monto): string
    {
        return '$'.number_format((float) $monto, 2);
    }

    /** Ejecuta la consulta con un máximo de filas y cuenta el total. */
    private function tabla(string $titulo, array $columnas, Builder $q, array $seleccion, callable $fila, array $orden,
        string|\Closure|null $nota = null, bool $agrupada = false, int $maximo = self::MAXIMO_FILAS, ?string $vacio = null): array
    {
        $total = $agrupada
            ? DB::query()->fromSub((clone $q)->select($seleccion), 't')->count()
            : (clone $q)->count();
        foreach ($orden as $columna) {
            $q->orderByRaw($columna instanceof Expression ? (string) $columna->getValue($q->getGrammar()) : $columna);
        }
        $filas = $q->select($seleccion)->limit($maximo)->get()->map($fila)->all();
        if ($total === 0) {
            return $this->aviso($vacio ?? 'No encontré registros con esos criterios entre los datos que usted puede consultar.');
        }

        $nota = $nota instanceof \Closure ? $nota($filas, $total) : $nota;

        return $this->resultado($titulo, $columnas, $filas, $total, $nota ?? "Encontré {$total} ".($total === 1 ? 'resultado' : 'resultados').'.');
    }

    private function resultado(string $titulo, array $columnas, array $filas, ?int $total = null, ?string $nota = null): array
    {
        return ['titulo' => $titulo, 'columnas' => array_values($columnas), 'filas' => $filas, 'total' => $total ?? count($filas), 'nota' => $nota];
    }

    private function aviso(string $mensaje): array
    {
        return ['titulo' => null, 'columnas' => [], 'filas' => [], 'total' => 0, 'nota' => $mensaje];
    }
}
