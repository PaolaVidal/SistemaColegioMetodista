<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Recuperación (bloque 4): una evaluación por clase y período que solo califica a quienes reprobaron el
 * período. Vale otro 30 %: su nota se promedia con la del examen (bloque 3) y ese resultado es el nuevo 30 %
 * del estudiante. La recuperación no suma peso propio al promedio.
 *
 * La vista calificaciones_efectivas aplica esa regla: excluye las notas de recuperación y entrega la nota del
 * examen ya promediada con la recuperación cuando el estudiante la tiene. Todos los promedios la usan.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE evaluaciones DROP CONSTRAINT evaluaciones_bloque_check');
        DB::statement('ALTER TABLE evaluaciones ADD CONSTRAINT evaluaciones_bloque_check CHECK (bloque IN (1, 2, 3, 4))');
        DB::statement('CREATE UNIQUE INDEX evaluaciones_recuperacion_unica ON evaluaciones (id_asignacion_curso, periodo) WHERE bloque = 4');

        DB::statement(<<<'SQL'
            CREATE VIEW calificaciones_efectivas AS
            SELECT c.id, c.id_evaluacion, c.id_matricula,
                   CASE WHEN r.nota IS NULL THEN c.nota ELSE ROUND((c.nota + r.nota) / 2, 2) END AS nota,
                   c.nota AS nota_original,
                   r.nota AS nota_recuperacion
            FROM calificaciones c
            JOIN evaluaciones e ON e.id = c.id_evaluacion
            LEFT JOIN evaluaciones er ON e.bloque = 3
                 AND er.bloque = 4
                 AND er.id_asignacion_curso = e.id_asignacion_curso
                 AND er.periodo = e.periodo
            LEFT JOIN calificaciones r ON r.id_evaluacion = er.id AND r.id_matricula = c.id_matricula
            WHERE e.bloque <> 4
            SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS calificaciones_efectivas');
        DB::statement('DROP INDEX IF EXISTS evaluaciones_recuperacion_unica');
        $recuperaciones = DB::table('evaluaciones')->where('bloque', 4)->pluck('id');
        DB::table('calificaciones')->whereIn('id_evaluacion', $recuperaciones)->delete();
        DB::table('evaluaciones')->whereIn('id', $recuperaciones)->delete();
        DB::statement('ALTER TABLE evaluaciones DROP CONSTRAINT evaluaciones_bloque_check');
        DB::statement('ALTER TABLE evaluaciones ADD CONSTRAINT evaluaciones_bloque_check CHECK (bloque IN (1, 2, 3))');
    }
};
