<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cada período se evalúa en tres bloques: 1 y 2 = 35 % cada uno, divididos en las actividades que el
 * docente quiera; 3 = examen del período, una única evaluación de 30 % que no se puede mover ni eliminar.
 *
 * Datos existentes: en cada clase y período la evaluación de mayor ponderación pasa a ser el examen (30 %)
 * y las demás se reparten en los bloques 1 y 2 (si un bloque excede 35 % se escala proporcionalmente).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('evaluaciones', function (Blueprint $table) {
            $table->smallInteger('bloque')->default(1);
        });
        DB::statement('ALTER TABLE evaluaciones ADD CONSTRAINT evaluaciones_bloque_check CHECK (bloque IN (1, 2, 3))');

        $grupos = DB::table('evaluaciones')->orderBy('id')->get()
            ->groupBy(fn ($e) => $e->id_asignacion_curso.':'.$e->periodo);
        foreach ($grupos as $evaluaciones) {
            $examen = $evaluaciones->sortByDesc(fn ($e) => (float) $e->ponderacion)->first();
            DB::table('evaluaciones')->where('id', $examen->id)->update(['bloque' => 3, 'ponderacion' => 30]);

            $bloques = [1 => [], 2 => []];
            $suma = 0.0;
            foreach ($evaluaciones->where('id', '<>', $examen->id) as $e) {
                $bloque = $suma + (float) $e->ponderacion <= 35 ? 1 : 2;
                $bloques[$bloque][] = $e;
                $suma += $bloque === 1 ? (float) $e->ponderacion : 0;
            }
            foreach ($bloques as $bloque => $lista) {
                $total = array_sum(array_map(fn ($e) => (float) $e->ponderacion, $lista));
                $factor = $total > 35 ? 35 / $total : 1;
                foreach ($lista as $e) {
                    DB::table('evaluaciones')->where('id', $e->id)->update([
                        'bloque' => $bloque,
                        'ponderacion' => max(0.01, floor((float) $e->ponderacion * $factor * 100) / 100),
                    ]);
                }
            }
        }

        // Un solo examen por clase y período.
        DB::statement('CREATE UNIQUE INDEX evaluaciones_examen_unico ON evaluaciones (id_asignacion_curso, periodo) WHERE bloque = 3');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS evaluaciones_examen_unico');
        DB::statement('ALTER TABLE evaluaciones DROP CONSTRAINT IF EXISTS evaluaciones_bloque_check');
        Schema::table('evaluaciones', function (Blueprint $table) {
            $table->dropColumn('bloque');
        });
    }
};
