<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Reglas de toda matrícula activa, sin importar por qué pantalla o ruta se registre. */
class ReglasMatricula
{
    /** Bloquea la sección: dos matrículas simultáneas no pueden tomar el mismo último cupo. */
    public static function exigirCupo(int $seccion, ?int $matricula = null): void
    {
        $registro = DB::table('secciones')->where('id', $seccion)->lockForUpdate()->first();
        $ocupados = self::ocupados($seccion, $matricula);
        if ($registro?->capacidad !== null && $ocupados >= $registro->capacidad) {
            throw ValidationException::withMessages(['id_seccion' => 'La sección ya no tiene cupos disponibles.']);
        }
    }

    public static function exigirEstudianteActivo(int $estudiante): void
    {
        if (! DB::table('estudiantes')->where('id', $estudiante)->value('activo')) {
            throw ValidationException::withMessages(['id_estudiante' => 'El estudiante está inactivo. Actívelo antes de matricularlo.']);
        }
    }

    public static function ocupados(int $seccion, ?int $excepto = null): int
    {
        return DB::table('matriculas')->where('id_seccion', $seccion)->where('estado', true)
            ->when($excepto, fn ($q) => $q->where('id', '<>', $excepto))->count();
    }
}
