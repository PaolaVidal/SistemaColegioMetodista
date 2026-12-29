<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReglasAsistencia
{
    /** Después del cierre del ciclo sí se permite, para poner al día clases que ya se dieron. */
    public static function exigirFecha(string $fecha, int $ciclo): void
    {
        $dia = substr($fecha, 0, 10);
        if ($dia > HoraEscolar::hoy()) {
            throw ValidationException::withMessages(['fecha' => 'No se puede registrar la asistencia de un día que aún no llega.']);
        }
        if ($dia < (string) DB::table('ciclos')->where('id', $ciclo)->value('fecha_inicio')) {
            throw ValidationException::withMessages(['fecha' => 'La fecha es anterior al inicio del ciclo escolar.']);
        }
    }
}
