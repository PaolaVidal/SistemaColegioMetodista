<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use App\Services\RelevoDocenteService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AsignacionCursoController extends CrudController
{
    protected string $tabla = 'asignaciones_cursos';

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $ciclo = $datos['id_ciclo'] ?? $actual?->id_ciclo;
        $seccion = $datos['id_seccion'] ?? $actual?->id_seccion;
        if ($ciclo && $seccion && ! DB::table('secciones')->where('id', $seccion)->where('id_ciclo', $ciclo)->exists()) {
            throw ValidationException::withMessages(['id_seccion' => 'La sección no pertenece al ciclo indicado.']);
        }

        $relevo = app(RelevoDocenteService::class);
        if ($actual === null) {
            $relevo->exigirActivo((int) $datos['id_docente']);

            return;
        }
        $cambia = fn (string $campo) => isset($datos[$campo]) && (int) $datos[$campo] !== (int) $actual->{$campo};
        if (($cambia('id_ciclo') || $cambia('id_seccion') || $cambia('id_asignatura')) && $relevo->registros($actual->id) !== []) {
            throw ValidationException::withMessages(['id_seccion' => 'La clase ya tiene registros: solo se puede cambiar su docente.']);
        }
        if ($cambia('id_docente')) {
            $relevo->validar($actual, (int) $datos['id_docente']);
        }
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($anterior && $nuevo && (int) $anterior->id_docente !== (int) $nuevo->id_docente) {
            app(RelevoDocenteService::class)->registrar($nuevo->id, $anterior->id_docente, $nuevo->id_docente, request()->user()->id);
        }
    }

    // Una clase con registros no se quita: se pasa a otro docente.
    public function destroy(int $registro)
    {
        app(ResourcePolicy::class)->autorizar(request()->user(), $this->tabla, 'D');
        $registros = app(RelevoDocenteService::class)->registros($registro);
        abort_if($registros !== [], 409, 'Esta clase tiene registros que deben conservarse ('
            .collect($registros)->map(fn ($total, $etiqueta) => "{$etiqueta}: {$total}")->implode(', ')
            .'). Use «Reasignar» para pasarla a otro docente.');

        return parent::destroy($registro);
    }
}
