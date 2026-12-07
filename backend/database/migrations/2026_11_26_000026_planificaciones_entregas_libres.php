<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Las dos entregas son por docente y no siguen un patrón por clase: el docente puede subir un solo
// archivo para todas sus clases o varios por separado. Se quita la regla de una planificación por
// clase y entrega; solo importa que el docente cubra ambas entregas del ciclo.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropUnique(['id_asignacion_curso', 'entrega']);
            $table->index(['id_asignacion_curso', 'entrega']);
        });
    }

    public function down(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropIndex(['id_asignacion_curso', 'entrega']);
            $table->unique(['id_asignacion_curso', 'entrega']);
        });
    }
};
