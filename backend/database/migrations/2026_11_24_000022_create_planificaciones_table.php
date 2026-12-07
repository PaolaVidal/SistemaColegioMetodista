<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Planificaciones de clase: documentos que el docente sube para una de sus clases
// (asignatura en un grado y sección) y un rango de fechas. El archivo vive en storage/app.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('planificaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_asignacion_curso')->constrained('asignaciones_cursos')->cascadeOnDelete();
            $table->string('titulo', 150);
            $table->text('descripcion')->nullable();
            $table->date('fecha_inicio');
            $table->date('fecha_fin')->nullable();
            $table->text('nombre_archivo');
            $table->text('ruta_archivo');
            $table->string('tipo_mime', 150);
            $table->bigInteger('tamano_bytes');
            $table->timestamps();
            $table->index('id_asignacion_curso');
        });
        DB::statement('ALTER TABLE planificaciones ADD CONSTRAINT planificaciones_fechas_check CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)');
    }

    public function down(): void
    {
        Schema::dropIfExists('planificaciones');
    }
};
