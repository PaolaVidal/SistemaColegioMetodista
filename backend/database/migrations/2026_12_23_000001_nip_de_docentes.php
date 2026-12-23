<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// NIP del docente: 9 caracteres exactos. Es opcional porque los docentes ya registrados no lo tienen.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('docente', function (Blueprint $table) {
            $table->string('nip', 9)->nullable()->unique();
        });
        DB::statement('ALTER TABLE docente ADD CONSTRAINT docente_nip_check CHECK (char_length(nip) = 9)');
    }

    public function down(): void
    {
        Schema::table('docente', function (Blueprint $table) {
            $table->dropColumn('nip');
        });
    }
};
