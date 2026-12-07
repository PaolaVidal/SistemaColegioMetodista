<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Un mismo documento (documentos_docentes) puede servir de planificación para varias clases:
// el docente lo sube una vez y elige todas las clases a las que aplica.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropUnique(['id_documento_docente']);
            $table->index('id_documento_docente');
        });
    }

    public function down(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropIndex(['id_documento_docente']);
            $table->unique('id_documento_docente');
        });
    }
};
