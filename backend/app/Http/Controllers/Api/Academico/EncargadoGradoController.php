<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Docente encargado (guía) de un grado en un ciclo. Solo el administrador lo asigna.
class EncargadoGradoController extends CrudController
{
    protected string $tabla = 'encargados_grado';

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $docente = $datos['id_docente'] ?? null;
        if ($docente && ! DB::table('docente')->where('id', $docente)->where('activo', true)->exists()) {
            throw ValidationException::withMessages(['id_docente' => 'Solo se puede asignar un docente activo como encargado.']);
        }
    }
}
