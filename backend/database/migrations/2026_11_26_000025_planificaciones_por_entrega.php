<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Las planificaciones se entregan dos veces por ciclo: la 1.ª entrega cubre la primera mitad del año
// escolar y la 2.ª la segunda. Cada clase tiene como máximo una planificación por entrega, y sus fechas
// pasan a ser las de esa mitad del ciclo (ver App\Support\EntregasPlanificacion).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->smallInteger('entrega')->nullable()->after('id_documento_docente');
        });

        // Las existentes se asignan a la mitad del ciclo en que empiezan y toman sus fechas.
        DB::statement('
            WITH mitades AS (
                SELECT p.id, c.fecha_inicio AS inicio, c.fecha_fin AS fin,
                       c.fecha_inicio + ((c.fecha_fin - c.fecha_inicio) / 2) AS mitad,
                       CASE WHEN p.fecha_inicio <= c.fecha_inicio + ((c.fecha_fin - c.fecha_inicio) / 2) THEN 1 ELSE 2 END AS entrega
                FROM planificaciones p
                JOIN asignaciones_cursos a ON a.id = p.id_asignacion_curso
                JOIN ciclos c ON c.id = a.id_ciclo
            )
            UPDATE planificaciones p
            SET entrega = m.entrega,
                fecha_inicio = CASE WHEN m.entrega = 1 THEN m.inicio ELSE m.mitad + 1 END,
                fecha_fin = CASE WHEN m.entrega = 1 THEN m.mitad ELSE m.fin END
            FROM mitades m
            WHERE m.id = p.id
        ');

        Schema::table('planificaciones', function (Blueprint $table) {
            $table->smallInteger('entrega')->nullable(false)->change();
            $table->unique(['id_asignacion_curso', 'entrega']);
        });
        DB::statement('ALTER TABLE planificaciones ADD CONSTRAINT planificaciones_entrega_check CHECK (entrega IN (1, 2))');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE planificaciones DROP CONSTRAINT IF EXISTS planificaciones_entrega_check');
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropUnique(['id_asignacion_curso', 'entrega']);
            $table->dropColumn('entrega');
        });
    }
};
