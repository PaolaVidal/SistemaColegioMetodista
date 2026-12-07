<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Support\PeriodosAcademicos;
use Illuminate\Validation\ValidationException;

// Cantidad de períodos de evaluación por grado y ciclo. La administra el administrador.
class PeriodoGradoController extends CrudController
{
    protected string $tabla = 'periodos_grado';

    protected function reglasAdicionales(): array
    {
        return ['cantidad_periodos' => ['min:1', 'max:'.PeriodosAcademicos::MAXIMO]];
    }

    protected function mensajesValidacion(): array
    {
        return [
            'cantidad_periodos.min' => 'Un grado debe tener al menos 1 período.',
            'cantidad_periodos.max' => 'Un grado puede tener como máximo '.PeriodosAcademicos::MAXIMO.' períodos.',
        ];
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $ciclo = $datos['id_ciclo'] ?? $actual?->id_ciclo;
        $grado = $datos['id_grado'] ?? $actual?->id_grado;
        $cantidad = $datos['cantidad_periodos'] ?? $actual?->cantidad_periodos;
        if (! $ciclo || ! $grado || ! $cantidad) {
            return;
        }
        $usado = PeriodosAcademicos::periodoMaximoUsado((int) $ciclo, (int) $grado);
        if ($usado > (int) $cantidad) {
            throw ValidationException::withMessages([
                'cantidad_periodos' => "No se puede reducir a {$cantidad} período(s): ya hay evaluaciones registradas en el período {$usado}.",
            ]);
        }
    }
}
