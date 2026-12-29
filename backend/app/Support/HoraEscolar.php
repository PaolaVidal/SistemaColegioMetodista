<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Fecha y hora del colegio. Lo que escriben las personas (publicación y entrega de tareas, anuncios, pagos)
 * se guarda en hora de El Salvador, mientras que el servidor trabaja en UTC: compararlo con now() adelanta 6 horas.
 */
class HoraEscolar
{
    public const ZONA = 'America/El_Salvador';

    public static function ahora(): string
    {
        return Carbon::now(self::ZONA)->toDateTimeString();
    }

    public static function hoy(): string
    {
        return Carbon::now(self::ZONA)->toDateString();
    }
}
