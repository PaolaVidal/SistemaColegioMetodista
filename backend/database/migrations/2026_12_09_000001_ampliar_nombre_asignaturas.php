<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Nombres como "Proyecto de vida y carrera" no caben en 20 caracteres. */
    public function up(): void
    {
        Schema::table('asignaturas', function (Blueprint $table) {
            $table->string('nombre', 60)->change();
        });
    }

    public function down(): void
    {
        Schema::table('asignaturas', function (Blueprint $table) {
            $table->string('nombre', 20)->change();
        });
    }
};
