<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Quién puede presentar la recuperación de un período: quien tiene nota del examen y cuyo promedio del
// período, sin recuperación, es menor que la nota mínima.
class Recuperacion
{
    /**
     * Promedio del período sin recuperación por matrícula: Σ(nota × ponderación) / Σ ponderación de los
     * bloques 1 a 3, y si tiene nota del examen.
     *
     * @param  list<int>  $matriculas
     * @return array<int, array{promedio: ?float, examen: bool}>
     */
    public static function situacion(int $asignacion, int $periodo, array $matriculas): array
    {
        $filas = DB::table('calificaciones as c')
            ->join('evaluaciones as e', 'e.id', '=', 'c.id_evaluacion')
            ->where('e.id_asignacion_curso', $asignacion)
            ->where('e.periodo', $periodo)
            ->where('e.bloque', '<', BloquesEvaluacion::RECUPERACION)
            ->whereIn('c.id_matricula', $matriculas)
            ->groupBy('c.id_matricula')
            ->selectRaw('c.id_matricula, ROUND(SUM(c.nota * e.ponderacion) / NULLIF(SUM(e.ponderacion), 0), 2) AS promedio,
                BOOL_OR(e.bloque = ?) AS examen', [BloquesEvaluacion::EXAMEN])
            ->get()->keyBy('id_matricula');

        return collect($matriculas)->mapWithKeys(fn ($m) => [$m => [
            'promedio' => isset($filas[$m]->promedio) ? (float) $filas[$m]->promedio : null,
            'examen' => (bool) ($filas[$m]->examen ?? false),
        ]])->all();
    }

    /** Rechaza notas de recuperación para quienes no reprobaron el período o aún no tienen nota del examen. */
    public static function validarNotas(object $evaluacion, array $matriculas): void
    {
        if ((int) $evaluacion->bloque !== BloquesEvaluacion::RECUPERACION) {
            return;
        }
        $nombres = DB::table('matriculas')->join('estudiantes', 'estudiantes.id', '=', 'matriculas.id_estudiante')
            ->whereIn('matriculas.id', $matriculas)
            ->selectRaw("matriculas.id, estudiantes.nombres || ' ' || estudiantes.apellidos as nombre")
            ->pluck('nombre', 'id');
        foreach (self::situacion((int) $evaluacion->id_asignacion_curso, (int) $evaluacion->periodo, $matriculas) as $matricula => $s) {
            $nombre = $nombres[$matricula] ?? 'El estudiante';
            if (! $s['examen']) {
                throw ValidationException::withMessages([
                    'calificaciones' => "{$nombre} aún no tiene nota del examen del período; la recuperación se promedia con ella.",
                ]);
            }
            if ($s['promedio'] === null || $s['promedio'] >= BloquesEvaluacion::NOTA_MINIMA) {
                throw ValidationException::withMessages([
                    'calificaciones' => "{$nombre} no reprobó el período (promedio {$s['promedio']}); la recuperación es solo para reprobados.",
                ]);
            }
        }
    }
}
