<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

// Las planificaciones se entregan dos veces por ciclo. El administrador define el rango de fechas de cada
// entrega (tabla entregas_planificacion); si no lo ha hecho, cada entrega cubre su mitad del ciclo:
// 1.ª entrega: del inicio del ciclo a la mitad; 2.ª entrega: del día siguiente a la mitad al fin del ciclo.
// La mitad es inicio + floor(días del ciclo / 2), igual que en el frontend.
class EntregasPlanificacion
{
    public const ENTREGAS = [1, 2];

    /** @return array{0: string, 1: string} fechas Y-m-d de inicio y fin de la entrega */
    public static function rango(int $ciclo, int $entrega): array
    {
        $configurada = DB::table('entregas_planificacion')
            ->where('id_ciclo', $ciclo)->where('entrega', $entrega)
            ->first(['fecha_inicio', 'fecha_fin']);
        if ($configurada) {
            return [(string) $configurada->fecha_inicio, (string) $configurada->fecha_fin];
        }

        return self::rangoPorDefecto($ciclo, $entrega);
    }

    public static function rangoPorDefecto(int $ciclo, int $entrega): array
    {
        $datos = DB::table('ciclos')->where('id', $ciclo)->first(['fecha_inicio', 'fecha_fin']);
        $inicio = CarbonImmutable::parse($datos->fecha_inicio)->startOfDay();
        $fin = CarbonImmutable::parse($datos->fecha_fin)->startOfDay();
        $mitad = $inicio->addDays(intdiv((int) $inicio->diffInDays($fin), 2));

        return $entrega === 1
            ? [$inicio->toDateString(), $mitad->toDateString()]
            : [$mitad->addDay()->toDateString(), $fin->toDateString()];
    }

    public static function rangoDeClase(int $asignacion, int $entrega): array
    {
        return self::rango((int) DB::table('asignaciones_cursos')->where('id', $asignacion)->value('id_ciclo'), $entrega);
    }
}
