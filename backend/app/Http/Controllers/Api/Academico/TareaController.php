<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Api\Support\CrudController;
use App\Support\HoraEscolar;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class TareaController extends CrudController
{
    protected string $tabla = 'tareas';

    public function store(Request $request)
    {
        $request->merge(['fecha_publicacion' => $request->input('fecha_publicacion') ?? HoraEscolar::ahora()]);

        return parent::store($request);
    }

    protected function reglasAdicionales(): array
    {
        return ['estado' => ['in:borrador,publicada,finalizada']];
    }

    protected function mensajesValidacion(): array
    {
        return ['titulo.max' => 'El título admite como máximo 150 caracteres.'];
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $publicacion = $datos['fecha_publicacion'] ?? $actual?->fecha_publicacion;
        $entrega = $datos['fecha_entrega'] ?? $actual?->fecha_entrega;
        if ($publicacion && $entrega && strtotime((string) $entrega) < strtotime((string) $publicacion)) {
            throw ValidationException::withMessages([
                'fecha_entrega' => 'La fecha de entrega no puede ser anterior a la de publicación.',
            ]);
        }
    }
}
