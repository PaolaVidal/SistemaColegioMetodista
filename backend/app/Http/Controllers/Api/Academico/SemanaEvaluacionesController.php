<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\SemanaEvaluacionesService;
use Illuminate\Http\Request;

// Horario de la semana de evaluaciones; solo lo gestiona el administrador. Los estudiantes y encargados
// lo reciben en su portal (PortalEstudianteController).
class SemanaEvaluacionesController extends Controller
{
    public function __construct(private SemanaEvaluacionesService $servicio) {}

    // GET /semana-evaluaciones: el horario vigente o null.
    public function show(Request $request)
    {
        $this->autorizar($request);

        return $this->respuesta();
    }

    // PUT /semana-evaluaciones: crea o reemplaza el horario vigente completo.
    public function update(Request $request)
    {
        $this->autorizar($request);
        $primero = SemanaEvaluacionesService::primerLunes();
        $datos = $request->validate([
            'fecha_inicio' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.$primero, function ($campo, $valor, $fallar) {
                if (date('N', strtotime($valor)) !== '1') {
                    $fallar('La semana debe empezar en lunes.');
                }
            }],
            'visible' => ['required', 'boolean'],
            'grados' => ['required', 'array'],
            'grados.*' => ['required', 'integer', 'distinct', 'exists:grados,id'],
            'bloques' => ['required', 'array'],
            'bloques.*.id_asignatura' => ['required', 'integer', 'distinct', 'exists:asignaturas,id'],
            'bloques.*.dia_semana' => ['required', 'in:'.implode(',', SemanaEvaluacionesService::DIAS)],
        ], [
            'fecha_inicio.after_or_equal' => 'Esa semana ya pasó. Elija la semana actual o una próxima.',
            'grados.required' => 'Seleccione al menos un grado.',
            'bloques.required' => 'Agregue al menos una asignatura al horario.',
            'bloques.*.id_asignatura.distinct' => 'Cada asignatura puede aparecer una sola vez en la semana.',
            'bloques.*.id_asignatura.exists' => 'Una de las asignaturas ya no existe. Recargue la página.',
            'bloques.*.dia_semana.in' => 'El día debe ser de lunes a viernes.',
        ]);
        $this->servicio->guardar($datos);

        return $this->respuesta();
    }

    // PATCH /semana-evaluaciones: { visible } muestra u oculta el horario a estudiantes, encargados y docentes.
    public function visibilidad(Request $request)
    {
        $this->autorizar($request);
        $datos = $request->validate(['visible' => ['required', 'boolean']]);
        abort_unless($this->servicio->cambiarVisibilidad((bool) $datos['visible']), 404, 'No hay un horario de evaluaciones vigente.');

        return $this->respuesta();
    }

    // GET /docente/semana-evaluaciones: solo lectura para los docentes; null si no hay ninguna vigente o está oculta.
    public function docente(Request $request)
    {
        abort_unless(app(ResourcePolicy::class)->rol($request->user()) === 'docente', 403, 'Esta consulta es solo para docentes.');

        return response()->json(['semana' => $this->servicio->paraDocentes()]);
    }

    private function respuesta()
    {
        return response()->json(['semana' => $this->servicio->vigente()]);
    }

    private function autorizar(Request $request): void
    {
        abort_unless(app(ResourcePolicy::class)->rol($request->user()) === 'administrador', 403,
            'Solo el administrador puede gestionar la semana de evaluaciones.');
    }
}
