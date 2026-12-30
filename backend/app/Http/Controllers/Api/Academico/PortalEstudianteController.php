<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\CuentasCobroService;
use App\Services\SemanaEvaluacionesService;
use App\Support\HoraEscolar;
use App\Support\PeriodosAcademicos;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Portal del estudiante y de su encargado (solo lectura): en una sola respuesta devuelve las matrículas,
// clases, horario, evaluaciones, notas, asistencia, tareas publicadas, deméritos y estado de cuenta de UN estudiante.
// El estudiante solo ve sus datos; el encargado, solo los de los hijos vinculados a él
// (estudiante_responsable). De los docentes solo se expone el nombre.
class PortalEstudianteController extends Controller
{
    private const CAMPOS_ESTUDIANTE = ['estudiantes.id', 'estudiantes.codigo_nie', 'estudiantes.nombres',
        'estudiantes.apellidos', 'estudiantes.correo', 'estudiantes.activo'];

    // GET /estudiante/portal: el estudiante con sesión iniciada.
    public function index(Request $request)
    {
        $usuario = $request->user();
        abort_unless(app(ResourcePolicy::class)->rol($usuario) === 'estudiante', 403, 'Este portal es solo para estudiantes.');

        $estudiante = DB::table('estudiantes')->where('id_usuario', $usuario->id)->first(self::CAMPOS_ESTUDIANTE);
        abort_if($estudiante === null, 404, 'Su cuenta no está vinculada a un expediente de estudiante.');

        return response()->json($this->portal($estudiante));
    }

    // GET /encargado/hijos: estudiantes a cargo del encargado, con su grado y sección actuales.
    public function hijos(Request $request)
    {
        $usuario = $request->user();
        $this->exigirEncargado($usuario);

        $hijos = $this->hijosDe($usuario->id)
            ->addSelect('estudiante_responsable.es_contacto_principal')
            ->orderBy('estudiantes.nombres')
            ->get()
            ->map(function ($hijo) {
                $actual = DB::table('matriculas')
                    ->join('ciclos', 'ciclos.id', '=', 'matriculas.id_ciclo')
                    ->join('secciones', 'secciones.id', '=', 'matriculas.id_seccion')
                    ->join('grados', 'grados.id', '=', 'secciones.id_grado')
                    ->where('matriculas.id_estudiante', $hijo->id)
                    ->where('matriculas.estado', true)
                    ->orderByDesc('ciclos.activo')->orderByDesc('ciclos.fecha_inicio')
                    ->first(['grados.nombre as grado', 'secciones.nombre as seccion']);

                return [
                    'id' => $hijo->id,
                    'codigo_nie' => $hijo->codigo_nie,
                    'nombres' => $hijo->nombres,
                    'apellidos' => $hijo->apellidos,
                    'activo' => (bool) $hijo->activo,
                    'es_contacto_principal' => (bool) $hijo->es_contacto_principal,
                    'grado' => $actual?->grado,
                    'seccion' => $actual ? trim($actual->seccion) : null,
                ];
            });

        return response()->json($hijos);
    }

    // GET /encargado/hijos/{estudiante}/portal: mismo contenido que el portal del estudiante.
    public function hijo(Request $request, int $estudiante)
    {
        $usuario = $request->user();
        $this->exigirEncargado($usuario);

        $hijo = $this->hijosDe($usuario->id)->where('estudiantes.id', $estudiante)->first();
        abort_if($hijo === null, 404, 'El estudiante no está vinculado a su cuenta.');

        return response()->json($this->portal($hijo));
    }

    private function exigirEncargado($usuario): void
    {
        abort_unless(app(ResourcePolicy::class)->rol($usuario) === 'responsable', 403, 'Este portal es solo para encargados.');
    }

    private function hijosDe(int $idUsuario)
    {
        return DB::table('estudiante_responsable')
            ->join('responsables', 'responsables.id', '=', 'estudiante_responsable.id_responsable')
            ->join('estudiantes', 'estudiantes.id', '=', 'estudiante_responsable.id_estudiante')
            ->where('responsables.id_usuario', $idUsuario)
            ->where('responsables.activo', true)
            ->select(self::CAMPOS_ESTUDIANTE);
    }

    private function portal(object $estudiante): array
    {
        $matriculas = DB::table('matriculas')
            ->join('ciclos', 'ciclos.id', '=', 'matriculas.id_ciclo')
            ->join('secciones', 'secciones.id', '=', 'matriculas.id_seccion')
            ->join('grados', 'grados.id', '=', 'secciones.id_grado')
            ->where('matriculas.id_estudiante', $estudiante->id)
            ->where('matriculas.estado', true)
            ->orderByDesc('ciclos.fecha_inicio')
            ->get([
                'matriculas.id as id_matricula', 'matriculas.id_ciclo', 'matriculas.id_seccion', 'secciones.id_grado',
                'grados.nombre as grado', 'secciones.nombre as seccion',
                'ciclos.fecha_inicio', 'ciclos.fecha_fin', 'ciclos.activo',
            ])
            ->map(fn ($m) => [
                'id_matricula' => $m->id_matricula,
                'id_ciclo' => $m->id_ciclo,
                'id_seccion' => $m->id_seccion,
                'id_grado' => $m->id_grado,
                'grado' => $m->grado,
                'seccion' => trim($m->seccion),
                'ciclo' => ['id' => $m->id_ciclo, 'fecha_inicio' => $m->fecha_inicio, 'fecha_fin' => $m->fecha_fin, 'activo' => (bool) $m->activo],
                'periodos' => PeriodosAcademicos::cantidad((int) $m->id_ciclo, (int) $m->id_grado),
            ]);
        $idsMatriculas = $matriculas->pluck('id_matricula');

        $clases = DB::table('asignaciones_cursos')
            ->join('asignaturas', 'asignaturas.id', '=', 'asignaciones_cursos.id_asignatura')
            ->join('docente', 'docente.id', '=', 'asignaciones_cursos.id_docente')
            ->where(function ($q) use ($matriculas) {
                foreach ($matriculas as $m) {
                    $q->orWhere(fn ($o) => $o->where('asignaciones_cursos.id_ciclo', $m['id_ciclo'])
                        ->where('asignaciones_cursos.id_seccion', $m['id_seccion']));
                }
            })
            ->when($matriculas->isEmpty(), fn ($q) => $q->whereRaw('1 = 0'))
            ->orderBy('asignaturas.nombre')
            ->get([
                'asignaciones_cursos.id', 'asignaciones_cursos.id_ciclo', 'asignaturas.nombre as asignatura',
                'asignaturas.codigo', 'asignaturas.descripcion',
                DB::raw("docente.nombres || ' ' || docente.apellidos as docente"),
            ]);
        $idsClases = $clases->pluck('id');

        $horarios = DB::table('horarios')->whereIn('id_asignacion_curso', $idsClases)
            ->orderBy('hora_inicio')
            ->get(['id', 'id_asignacion_curso', 'dia_semana', 'hora_inicio', 'hora_fin']);

        $evaluaciones = DB::table('evaluaciones')->whereIn('id_asignacion_curso', $idsClases)
            ->orderBy('periodo')->orderBy('id')
            ->get(['id', 'id_asignacion_curso', 'nombre', 'ponderacion', 'periodo', 'bloque']);

        $calificaciones = DB::table('calificaciones')->whereIn('id_matricula', $idsMatriculas)
            ->get(['id_evaluacion', 'id_matricula', 'nota']);

        $asistencias = DB::table('asistencias')->whereIn('id_matricula', $idsMatriculas)
            ->orderByDesc('fecha')
            ->get(['id', 'id_matricula', 'id_asignacion_curso', 'fecha', 'estado']);

        // Solo tareas ya publicadas (los borradores y las programadas a futuro no se muestran).
        $tareas = DB::table('tareas')->whereIn('id_asignacion_curso', $idsClases)
            ->where('estado', '<>', 'borrador')
            ->where('fecha_publicacion', '<=', HoraEscolar::ahora())
            ->orderBy('fecha_entrega')
            ->get(['id', 'id_asignacion_curso', 'titulo', 'descripcion', 'fecha_entrega', 'fecha_publicacion', 'estado']);

        app(CuentasCobroService::class)->actualizarVencidas();
        $cuentas = DB::table('cuentas_por_cobrar')->where('id_estudiante', $estudiante->id)
            ->orderByDesc('fecha_vencimiento')
            ->get(['id', 'concepto', 'monto_original', 'monto_mora', 'saldo_pendiente', 'fecha_emision', 'fecha_vencimiento', 'estado']);
        $pagos = DB::table('pagos')->whereIn('id_cuenta_cobrar', $cuentas->pluck('id'))
            ->orderByDesc('fecha_pago')
            ->get(['id', 'id_cuenta_cobrar', 'concepto', 'monto_pago', 'fecha_pago', 'numero_comprobante']);

        // Historial de deméritos, vigentes y anulados. De quien lo registró solo se expone el nombre
        // del docente o, si no es docente, su rol (p. ej. "Administrador").
        $demeritos = DB::table('demeritos')
            ->join('usuarios', 'usuarios.id', '=', 'demeritos.registrado_por')
            ->leftJoin('roles', 'roles.id', '=', 'usuarios.id_rol')
            ->leftJoin('docente', 'docente.id_usuario', '=', 'usuarios.id')
            ->where('demeritos.id_estudiante', $estudiante->id)
            ->orderByDesc('demeritos.created_at')->orderByDesc('demeritos.id')
            ->get([
                'demeritos.id', 'demeritos.motivo', 'demeritos.estado', 'demeritos.created_at as fecha',
                DB::raw("coalesce(docente.nombres || ' ' || docente.apellidos, roles.nombre, 'Colegio') as registrado_por"),
            ]);

        // Semana de evaluaciones del grado que cursa: el del ciclo activo o, si no hay, el de su última matrícula.
        $actual = $matriculas->first(fn ($m) => $m['ciclo']['activo']) ?? $matriculas->first();

        return [
            'estudiante' => $estudiante,
            'matriculas' => $matriculas,
            'clases' => $clases,
            'horarios' => $horarios,
            'semana_evaluaciones' => $actual ? app(SemanaEvaluacionesService::class)->paraGrado((int) $actual['id_grado']) : null,
            'evaluaciones' => $evaluaciones,
            'calificaciones' => $calificaciones,
            'asistencias' => $asistencias,
            'tareas' => $tareas,
            'cuentas' => $cuentas,
            'pagos' => $pagos,
            'demeritos' => $demeritos,
        ];
    }
}
