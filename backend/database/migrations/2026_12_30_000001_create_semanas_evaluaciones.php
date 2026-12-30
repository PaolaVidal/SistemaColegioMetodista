<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Semana de evaluaciones: un solo horario para todo el colegio, con el orden de las asignaturas de lunes a viernes
// (sin horas) y los grados que pueden verlo. `fecha_inicio` es el lunes de esa semana.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('semanas_evaluaciones', function (Blueprint $table) {
            $table->id();
            $table->date('fecha_inicio')->unique();
            $table->boolean('visible')->default(true);
        });
        DB::statement('ALTER TABLE semanas_evaluaciones ADD CONSTRAINT semanas_evaluaciones_lunes_check CHECK (extract(isodow from fecha_inicio) = 1)');

        Schema::create('semana_evaluaciones_grados', function (Blueprint $table) {
            $table->foreignId('id_semana')->constrained('semanas_evaluaciones')->cascadeOnDelete();
            $table->foreignId('id_grado')->constrained('grados')->cascadeOnDelete();
            $table->primary(['id_semana', 'id_grado']);
        });

        Schema::create('semana_evaluaciones_bloques', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_semana')->constrained('semanas_evaluaciones')->cascadeOnDelete();
            $table->foreignId('id_asignatura')->constrained('asignaturas')->cascadeOnDelete();
            $table->string('dia_semana', 20);
            $table->unsignedSmallInteger('orden');
            $table->unique(['id_semana', 'id_asignatura']);
            $table->unique(['id_semana', 'dia_semana', 'orden']);
        });
        DB::statement("ALTER TABLE semana_evaluaciones_bloques ADD CONSTRAINT semana_evaluaciones_bloques_dia_check
            CHECK (dia_semana IN ('Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('semana_evaluaciones_bloques');
        Schema::dropIfExists('semana_evaluaciones_grados');
        Schema::dropIfExists('semanas_evaluaciones');
    }
};
