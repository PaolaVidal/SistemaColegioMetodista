<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Configuración académica por ciclo y grado:
// - periodos_grado: cuántos períodos de evaluación tiene un grado en un ciclo (sin fila = 3).
// - encargados_grado: docente encargado (guía) de un grado en un ciclo; ve el rendimiento de todo el grado.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('periodos_grado', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_ciclo')->constrained('ciclos')->cascadeOnDelete();
            $table->foreignId('id_grado')->constrained('grados')->cascadeOnDelete();
            $table->smallInteger('cantidad_periodos');
            $table->timestamps();
            $table->unique(['id_ciclo', 'id_grado']);
        });
        DB::statement('ALTER TABLE periodos_grado ADD CONSTRAINT periodos_grado_cantidad_check CHECK (cantidad_periodos BETWEEN 1 AND 6)');

        Schema::create('encargados_grado', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_ciclo')->constrained('ciclos')->cascadeOnDelete();
            $table->foreignId('id_grado')->constrained('grados')->cascadeOnDelete();
            $table->foreignId('id_docente')->constrained('docente')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['id_ciclo', 'id_grado']);
            $table->index('id_docente');
        });

        // Las bases existentes quedan con 3 períodos explícitos, igual que antes del cambio.
        DB::statement('
            INSERT INTO periodos_grado (id_ciclo, id_grado, cantidad_periodos, created_at, updated_at)
            SELECT c.id, g.id, LEAST(6, GREATEST(3, COALESCE((
                SELECT MAX(e.periodo) FROM evaluaciones e
                JOIN asignaciones_cursos a ON a.id = e.id_asignacion_curso
                JOIN secciones s ON s.id = a.id_seccion
                WHERE a.id_ciclo = c.id AND s.id_grado = g.id
            ), 0))), now(), now()
            FROM ciclos c CROSS JOIN grados g
        ');
    }

    public function down(): void
    {
        Schema::dropIfExists('encargados_grado');
        Schema::dropIfExists('periodos_grado');
    }
};
