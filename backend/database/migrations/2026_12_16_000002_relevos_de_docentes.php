<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Historial de cambios de docente en una clase y protección de lo que registró el docente anterior:
// ninguna eliminación de docentes, clases o documentos arrastra tareas, planificaciones ni encargos.
return new class extends Migration
{
    private const RELACIONES = [
        ['tareas', 'id_asignacion_curso', 'asignaciones_cursos'],
        ['planificaciones', 'id_asignacion_curso', 'asignaciones_cursos'],
        ['planificaciones', 'id_documento_docente', 'documentos_docentes'],
        ['documentos_docentes', 'id_docente', 'docente'],
        ['encargados_grado', 'id_docente', 'docente'],
    ];

    public function up(): void
    {
        Schema::create('relevos_docente', function (Blueprint $table) {
            $table->id();
            $table->foreignId('id_asignacion_curso')->index()->constrained('asignaciones_cursos')->cascadeOnDelete();
            $table->foreignId('id_docente_anterior')->constrained('docente')->restrictOnDelete();
            $table->foreignId('id_docente_nuevo')->constrained('docente')->restrictOnDelete();
            $table->foreignId('id_usuario')->nullable()->constrained('usuarios')->nullOnDelete();
            // Último id de cada tabla al momento del cambio: lo anterior es del docente que dejó la clase.
            $table->jsonb('ultimos_registros');
            $table->timestamp('created_at')->useCurrent();
        });
        $this->alEliminar('RESTRICT');
    }

    public function down(): void
    {
        $this->alEliminar('CASCADE');
        Schema::dropIfExists('relevos_docente');
    }

    private function alEliminar(string $accion): void
    {
        foreach (self::RELACIONES as [$tabla, $columna, $destino]) {
            $nombre = "{$tabla}_{$columna}_foreign";
            DB::statement("ALTER TABLE {$tabla} DROP CONSTRAINT {$nombre}, ADD CONSTRAINT {$nombre} "
                ."FOREIGN KEY ({$columna}) REFERENCES {$destino}(id) ON DELETE {$accion}");
        }
    }
};
