<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use Illuminate\Validation\ValidationException;

class HorarioController extends CrudController
{
    protected string $tabla = 'horarios';

    private const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

    protected function reglasAdicionales(): array
    {
        return ['dia_semana' => ['in:'.implode(',', self::DIAS)]];
    }

    protected function mensajesValidacion(): array
    {
        return ['dia_semana.in' => 'El día debe ser de lunes a viernes.'];
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $inicio = $datos['hora_inicio'] ?? $actual?->hora_inicio;
        $fin = $datos['hora_fin'] ?? $actual?->hora_fin;
        if ($inicio && $fin && strtotime($inicio) >= strtotime($fin)) {
            throw ValidationException::withMessages(['hora_fin' => 'La hora final debe ser posterior a la inicial.']);
        }
    }
}
