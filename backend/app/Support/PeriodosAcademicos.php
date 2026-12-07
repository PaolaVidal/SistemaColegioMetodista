<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

// Cantidad de períodos de evaluación de un grado en un ciclo (tabla periodos_grado).
class PeriodosAcademicos
{
    public const POR_DEFECTO = 3;

    public const MAXIMO = 6;

    public static function cantidad(int $ciclo, int $grado): int
    {
        return (int) (DB::table('periodos_grado')
            ->where('id_ciclo', $ciclo)
            ->where('id_grado', $grado)
            ->value('cantidad_periodos') ?? self::POR_DEFECTO);
    }

    public static function deAsignacion(int $asignacion): int
    {
        $datos = DB::table('asignaciones_cursos')
            ->join('secciones', 'secciones.id', '=', 'asignaciones_cursos.id_seccion')
            ->where('asignaciones_cursos.id', $asignacion)
            ->first(['asignaciones_cursos.id_ciclo', 'secciones.id_grado']);

        return $datos ? self::cantidad((int) $datos->id_ciclo, (int) $datos->id_grado) : self::POR_DEFECTO;
    }

    // Mayor período que ya usa alguna evaluación del grado en el ciclo (0 si no hay).
    public static function periodoMaximoUsado(int $ciclo, int $grado): int
    {
        return (int) DB::table('evaluaciones')
            ->join('asignaciones_cursos', 'asignaciones_cursos.id', '=', 'evaluaciones.id_asignacion_curso')
            ->join('secciones', 'secciones.id', '=', 'asignaciones_cursos.id_seccion')
            ->where('asignaciones_cursos.id_ciclo', $ciclo)
            ->where('secciones.id_grado', $grado)
            ->max('evaluaciones.periodo');
    }
}
