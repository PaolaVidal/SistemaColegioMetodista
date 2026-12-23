<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Cada anuncio indica a qué roles va dirigido: "todos" o una lista separada por comas
// (secretaria, docente, estudiante, responsable). El administrador los ve todos.
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE anuncios ADD COLUMN destinatarios varchar(60) NOT NULL DEFAULT 'todos'");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE anuncios DROP COLUMN destinatarios');
    }
};
