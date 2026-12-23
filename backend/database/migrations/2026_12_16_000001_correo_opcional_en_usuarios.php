<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Un responsable puede no tener correo: inicia sesión con su nombre de usuario.
// Para los demás roles el correo sigue siendo obligatorio (lo valida UsuarioController).
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE usuarios ALTER COLUMN correo DROP NOT NULL');
    }

    public function down(): void
    {
        DB::statement("UPDATE usuarios SET correo = 'sin-correo-' || id || '@colegiometodista.test' WHERE correo IS NULL");
        DB::statement('ALTER TABLE usuarios ALTER COLUMN correo SET NOT NULL');
    }
};
