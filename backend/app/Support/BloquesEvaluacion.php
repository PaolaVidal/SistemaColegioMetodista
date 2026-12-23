<?php

namespace App\Support;

// Estructura de cada período: dos bloques de actividades libres (35 % cada uno), un examen único de 30 % y,
// para quienes reprobaron el período, una recuperación que equivale a otro 30 %: se promedia con el examen y
// ese resultado reemplaza la nota del examen (ver la vista calificaciones_efectivas).
class BloquesEvaluacion
{
    public const EXAMEN = 3;

    public const RECUPERACION = 4;

    public const NOMBRE_EXAMEN = 'Examen del período';

    public const NOMBRE_RECUPERACION = 'Recuperación';

    public const NOTA_MINIMA = 5;

    /** Ponderación máxima de cada bloque (el examen y la recuperación valen exactamente esto). */
    public const PESOS = [1 => 35, 2 => 35, self::EXAMEN => 30, self::RECUPERACION => 30];

    /** Bloques que solo admiten una evaluación por clase y período, con ponderación fija. */
    public static function esFijo(int $bloque): bool
    {
        return in_array($bloque, [self::EXAMEN, self::RECUPERACION], true);
    }

    public static function peso(int $bloque): int
    {
        return self::PESOS[$bloque] ?? 0;
    }
}
