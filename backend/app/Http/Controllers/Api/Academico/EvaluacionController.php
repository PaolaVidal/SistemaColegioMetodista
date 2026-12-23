<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use App\Services\RendimientoNotificacionService;
use App\Support\BloquesEvaluacion;
use App\Support\PeriodosAcademicos;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Cada período tiene tres bloques: el primer 35 % y el segundo 35 % se dividen en las actividades que el
// docente quiera (la suma de cada bloque no supera 35 %), y el último 30 % es un único examen inamovible:
// siempre vale 30 %, no cambia de período ni de bloque y no se puede eliminar (solo cambiar su nombre).
// Además puede haber una recuperación (bloque 4) para quienes reprobaron: vale otro 30 % que se promedia
// con el examen. Es única por período, requiere que el examen exista y solo se elimina si no tiene notas.
class EvaluacionController extends CrudController
{
    protected string $tabla = 'evaluaciones';

    protected function reglasAdicionales(): array
    {
        return [
            'ponderacion' => ['gt:0', 'lte:100'],
            'periodo' => ['min:1', 'max:12'],
            'bloque' => ['in:1,2,3,4'],
        ];
    }

    protected function mensajesValidacion(): array
    {
        return ['bloque.in' => 'El bloque debe ser 1 (primer 35 %), 2 (segundo 35 %), 3 (examen de 30 %) o 4 (recuperación).'];
    }

    // El examen y la recuperación se crean sin indicar la ponderación: siempre valen 30 %.
    public function store(Request $request)
    {
        $bloque = (int) $request->input('bloque');
        if (BloquesEvaluacion::esFijo($bloque) && ! $request->has('ponderacion')) {
            $request->merge(['ponderacion' => BloquesEvaluacion::peso($bloque)]);
        }

        return parent::store($request);
    }

    public function destroy(int $registro)
    {
        // Solo se informa sobre evaluaciones que el usuario puede ver; las demás siguen dando 404.
        $visible = app(ResourcePolicy::class)->visible(request()->user(), 'evaluaciones', $registro);
        $evaluacion = $visible ? DB::table('evaluaciones')->where('id', $registro)->first(['id', 'bloque']) : null;
        abort_if($evaluacion && (int) $evaluacion->bloque === BloquesEvaluacion::EXAMEN, 422,
            'El examen del período (30 %) es fijo y no se puede eliminar.');
        abort_if($evaluacion && (int) $evaluacion->bloque === BloquesEvaluacion::RECUPERACION
            && DB::table('calificaciones')->where('id_evaluacion', $evaluacion->id)->exists(), 422,
            'La recuperación ya tiene notas registradas y no se puede eliminar.');

        return parent::destroy($registro);
    }

    protected function preparar(array $datos): array
    {
        $bloque = (int) ($datos['bloque'] ?? 0);
        if (BloquesEvaluacion::esFijo($bloque)) {
            $datos['ponderacion'] = BloquesEvaluacion::peso($bloque);
        }

        return $datos;
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $asignacion = $datos['id_asignacion_curso'] ?? $actual?->id_asignacion_curso;
        $periodo = $datos['periodo'] ?? $actual?->periodo;
        $bloque = (int) ($datos['bloque'] ?? $actual?->bloque ?? 1);
        $ponderacion = $datos['ponderacion'] ?? $actual?->ponderacion
            ?? (BloquesEvaluacion::esFijo($bloque) ? BloquesEvaluacion::peso($bloque) : null);

        if ($actual && BloquesEvaluacion::esFijo((int) $actual->bloque)) {
            $this->validarFijaExistente($datos, $actual);
        } elseif ($actual && BloquesEvaluacion::esFijo($bloque)) {
            throw ValidationException::withMessages(['bloque' => 'Una actividad no puede convertirse en el examen ni en la recuperación.']);
        }
        if (! $asignacion || ! $periodo || ! $ponderacion) {
            return;
        }

        $periodos = PeriodosAcademicos::deAsignacion((int) $asignacion);
        if ((int) $periodo > $periodos) {
            throw ValidationException::withMessages([
                'periodo' => "El grado de esta clase tiene {$periodos} período(s) en el ciclo; elija un período entre 1 y {$periodos}.",
            ]);
        }

        DB::table('asignaciones_cursos')->where('id', $asignacion)->lockForUpdate()->first();
        $delPeriodo = fn () => DB::table('evaluaciones')
            ->where('id_asignacion_curso', $asignacion)
            ->where('periodo', $periodo);
        $consulta = $delPeriodo()->where('bloque', $bloque);
        if ($actual) {
            $consulta->where('id', '<>', $actual->id);
        }

        if (BloquesEvaluacion::esFijo($bloque)) {
            $esExamen = $bloque === BloquesEvaluacion::EXAMEN;
            if ($consulta->exists()) {
                throw ValidationException::withMessages(['bloque' => $esExamen
                    ? 'El período ya tiene su examen de 30 %.' : 'El período ya tiene su recuperación.']);
            }
            if (abs((float) $ponderacion - BloquesEvaluacion::peso($bloque)) > 0.001) {
                throw ValidationException::withMessages(['ponderacion' => ($esExamen ? 'El examen del período' : 'La recuperación')
                    .' vale siempre 30 %.']);
            }
            if (! $esExamen && ! $delPeriodo()->where('bloque', BloquesEvaluacion::EXAMEN)->exists()) {
                throw ValidationException::withMessages([
                    'bloque' => 'La recuperación se promedia con el examen del período: primero registre el examen.',
                ]);
            }

            return;
        }

        $maximo = BloquesEvaluacion::peso($bloque);
        $ocupado = round((float) $consulta->sum('ponderacion'), 2);
        if ($ocupado + (float) $ponderacion > $maximo + 0.001) {
            $disponible = max(0, round($maximo - $ocupado, 2));
            $nombre = $bloque === 1 ? 'primer' : 'segundo';
            throw ValidationException::withMessages([
                'ponderacion' => "Las actividades del {$nombre} bloque suman como máximo {$maximo} %; quedan {$disponible} % disponibles.",
            ]);
        }
    }

    // Del examen y de la recuperación solo se puede cambiar el nombre.
    private function validarFijaExistente(array $datos, object $actual): void
    {
        $nombre = (int) $actual->bloque === BloquesEvaluacion::EXAMEN ? 'El examen del período' : 'La recuperación';
        foreach (['id_asignacion_curso', 'periodo', 'bloque', 'ponderacion'] as $campo) {
            if (array_key_exists($campo, $datos) && (float) $datos[$campo] !== (float) $actual->{$campo}) {
                throw ValidationException::withMessages([
                    $campo => "{$nombre} es fijo (30 %): solo se puede cambiar su nombre.",
                ]);
            }
        }
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if (! $anterior || ! $nuevo || (
            $anterior->ponderacion == $nuevo->ponderacion
            && $anterior->periodo == $nuevo->periodo
            && $anterior->id_asignacion_curso == $nuevo->id_asignacion_curso
        )) {
            return;
        }

        $service = app(RendimientoNotificacionService::class);
        $combinaciones = [];
        foreach ([$anterior, $nuevo] as $evaluacion) {
            $combinaciones[$evaluacion->id_asignacion_curso.':'.$evaluacion->periodo] =
                [$evaluacion->id_asignacion_curso, $evaluacion->periodo];
        }

        foreach ($combinaciones as [$asignacionId, $periodo]) {
            $asignacion = DB::table('asignaciones_cursos')->where('id', $asignacionId)
                ->first(['id_ciclo', 'id_seccion']);
            if (! $asignacion) {
                continue;
            }

            $matriculas = DB::table('matriculas')
                ->where('id_ciclo', $asignacion->id_ciclo)
                ->where('id_seccion', $asignacion->id_seccion)
                ->pluck('id');
            foreach ($matriculas as $matriculaId) {
                $service->evaluar($matriculaId, $asignacionId, $periodo);
            }
        }
    }
}
