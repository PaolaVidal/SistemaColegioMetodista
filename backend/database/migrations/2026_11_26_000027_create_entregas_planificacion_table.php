<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Rango de fechas de cada entrega de planificaciones en un ciclo, definido por el administrador.
// Sin fila, la entrega cubre su mitad del ciclo (ver App\Support\EntregasPlanificacion).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('entregas_planificacion', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_ciclo')->constrained('ciclos')->cascadeOnDelete();
            $table->smallInteger('entrega');
            $table->date('fecha_inicio');
            $table->date('fecha_fin');
            $table->timestamps();
            $table->unique(['id_ciclo', 'entrega']);
        });
        DB::statement('ALTER TABLE entregas_planificacion ADD CONSTRAINT entregas_planificacion_entrega_check CHECK (entrega IN (1, 2))');
        DB::statement('ALTER TABLE entregas_planificacion ADD CONSTRAINT entregas_planificacion_fechas_check CHECK (fecha_fin >= fecha_inicio)');
    }

    public function down(): void
    {
        Schema::dropIfExists('entregas_planificacion');
    }
};
