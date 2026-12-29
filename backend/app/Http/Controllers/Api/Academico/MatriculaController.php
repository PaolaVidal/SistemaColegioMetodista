<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Support\ReglasMatricula;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MatriculaController extends CrudController
{
    protected string $tabla = 'matriculas';

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $ciclo = $datos['id_ciclo'] ?? $actual?->id_ciclo;
        $seccion = $datos['id_seccion'] ?? $actual?->id_seccion;
        if ($ciclo && $seccion && ! DB::table('secciones')->where('id', $seccion)->where('id_ciclo', $ciclo)->exists()) {
            throw ValidationException::withMessages(['id_seccion' => 'La sección no pertenece al ciclo indicado.']);
        }

        // Solo se revisa lo que cambia: corregir otro dato de una matrícula ya hecha no la vuelve a evaluar.
        if (! ($datos['estado'] ?? $actual?->estado ?? true)) {
            return;
        }
        $estudiante = $datos['id_estudiante'] ?? $actual?->id_estudiante;
        $activar = $actual === null || ! $actual->estado;
        if ($activar || (int) $estudiante !== (int) $actual->id_estudiante) {
            ReglasMatricula::exigirEstudianteActivo((int) $estudiante);
        }
        if ($activar || (int) $seccion !== (int) $actual->id_seccion) {
            ReglasMatricula::exigirCupo((int) $seccion, $actual?->id);
        }
    }
}
