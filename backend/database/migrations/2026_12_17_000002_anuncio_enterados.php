<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Registro de los docentes que marcaron "Estoy enterado" en un anuncio.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('anuncio_enterados', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->foreignId('id_anuncio')->constrained('anuncios')->cascadeOnDelete();
            $tabla->foreignId('id_usuario')->constrained('usuarios')->cascadeOnDelete();
            $tabla->timestamp('enterado_en')->useCurrent();
            $tabla->unique(['id_anuncio', 'id_usuario']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('anuncio_enterados');
    }
};
