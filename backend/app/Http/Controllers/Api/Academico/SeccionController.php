<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Support\ReglasMatricula;
use Illuminate\Validation\ValidationException;

class SeccionController extends CrudController
{
    protected string $tabla = 'secciones';

    protected function reglasAdicionales(): array
    {
        return ['capacidad' => ['min:1']];
    }

    protected function mensajesValidacion(): array
    {
        return ['capacidad.min' => 'La capacidad debe ser de al menos 1 estudiante.'];
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        if ($actual === null || ! isset($datos['capacidad'])) {
            return;
        }
        $ocupados = ReglasMatricula::ocupados($actual->id);
        if ($datos['capacidad'] < $ocupados) {
            throw ValidationException::withMessages([
                'capacidad' => "La sección ya tiene {$ocupados} estudiante(s) matriculados; la capacidad no puede ser menor.",
            ]);
        }
    }
}
