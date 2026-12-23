<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Support\PeriodosAcademicos;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Rendimiento de los grados a cargo del docente (encargados_grado): todas las secciones del grado
// y todas sus asignaturas, aunque las impartan otros docentes. Es solo lectura: no amplía el alcance
// de ResourcePolicy, que también autoriza escrituras de asistencia y calificaciones.
class GradoEncargadoController extends Controller
{
    public function index(Request $request)
    {
        $usuario = $request->user();
        abort_unless(app(ResourcePolicy::class)->rol($usuario) === 'docente', 403, 'Solo los docentes tienen grados a cargo.');

        $encargos = DB::table('encargados_grado')
            ->join('docente', 'docente.id', '=', 'encargados_grado.id_docente')
            ->join('grados', 'grados.id', '=', 'encargados_grado.id_grado')
            ->join('ciclos', 'ciclos.id', '=', 'encargados_grado.id_ciclo')
            ->where('docente.id_usuario', $usuario->id)
            ->orderByDesc('ciclos.fecha_inicio')
            ->orderBy('grados.id')
            ->get([
                'encargados_grado.id', 'encargados_grado.id_ciclo', 'encargados_grado.id_grado', 'grados.nombre as grado',
                'ciclos.fecha_inicio', 'ciclos.fecha_fin', 'ciclos.activo',
            ]);

        return response()->json($encargos->map(fn ($encargo) => $this->detalle($encargo))->values());
    }

    private function detalle(object $encargo): array
    {
        $secciones = DB::table('secciones')
            ->where('id_ciclo', $encargo->id_ciclo)
            ->where('id_grado', $encargo->id_grado)
            ->orderBy('nombre')
            ->get(['id', 'nombre', 'capacidad'])
            ->map(fn ($s) => ['id' => $s->id, 'nombre' => trim($s->nombre), 'capacidad' => $s->capacidad]);
        $idsSecciones = $secciones->pluck('id');

        $asignaciones = DB::table('asignaciones_cursos')
            ->join('asignaturas', 'asignaturas.id', '=', 'asignaciones_cursos.id_asignatura')
            ->join('docente', 'docente.id', '=', 'asignaciones_cursos.id_docente')
            ->where('asignaciones_cursos.id_ciclo', $encargo->id_ciclo)
            ->whereIn('asignaciones_cursos.id_seccion', $idsSecciones)
            ->orderBy('asignaturas.nombre')
            ->get([
                'asignaciones_cursos.id', 'asignaciones_cursos.id_seccion', 'asignaturas.id as id_asignatura',
                'asignaturas.nombre as asignatura', 'asignaturas.codigo',
                DB::raw("docente.nombres || ' ' || docente.apellidos as docente"),
            ]);
        $idsAsignaciones = $asignaciones->pluck('id');

        $estudiantes = DB::table('matriculas')
            ->join('estudiantes', 'estudiantes.id', '=', 'matriculas.id_estudiante')
            ->where('matriculas.id_ciclo', $encargo->id_ciclo)
            ->whereIn('matriculas.id_seccion', $idsSecciones)
            ->where('matriculas.estado', true)
            ->orderBy('estudiantes.apellidos')
            ->orderBy('estudiantes.nombres')
            ->get([
                'matriculas.id as id_matricula', 'matriculas.id_seccion', 'estudiantes.id as id_estudiante',
                'estudiantes.codigo_nie', 'estudiantes.nombres', 'estudiantes.apellidos', 'estudiantes.correo',
            ]);
        $idsMatriculas = $estudiantes->pluck('id_matricula');

        $evaluaciones = DB::table('evaluaciones')
            ->whereIn('id_asignacion_curso', $idsAsignaciones)
            ->orderBy('periodo')
            ->get(['id', 'id_asignacion_curso', 'nombre', 'ponderacion', 'periodo', 'bloque']);

        $calificaciones = DB::table('calificaciones')
            ->whereIn('id_evaluacion', $evaluaciones->pluck('id'))
            ->whereIn('id_matricula', $idsMatriculas)
            ->get(['id_evaluacion', 'id_matricula', 'nota']);

        $asistencias = DB::table('asistencias')
            ->whereIn('id_asignacion_curso', $idsAsignaciones)
            ->whereIn('id_matricula', $idsMatriculas)
            ->groupBy('id_matricula', 'id_asignacion_curso', 'estado')
            ->get(['id_matricula', 'id_asignacion_curso', 'estado', DB::raw('count(*) as total')]);

        return [
            'id' => $encargo->id,
            'id_ciclo' => $encargo->id_ciclo,
            'id_grado' => $encargo->id_grado,
            'grado' => $encargo->grado,
            'ciclo' => [
                'id' => $encargo->id_ciclo,
                'fecha_inicio' => $encargo->fecha_inicio,
                'fecha_fin' => $encargo->fecha_fin,
                'activo' => (bool) $encargo->activo,
            ],
            'periodos' => PeriodosAcademicos::cantidad((int) $encargo->id_ciclo, (int) $encargo->id_grado),
            'secciones' => $secciones,
            'asignaciones' => $asignaciones,
            'estudiantes' => $estudiantes,
            'evaluaciones' => $evaluaciones,
            'calificaciones' => $calificaciones,
            'asistencias' => $asistencias,
        ];
    }
}
