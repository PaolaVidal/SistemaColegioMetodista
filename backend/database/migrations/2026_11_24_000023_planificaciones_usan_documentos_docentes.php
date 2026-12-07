<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// El documento de cada planificación pasa a documentos_docentes (tipo "Planificación").
// planificaciones conserva solo sus propios campos y la referencia id_documento_docente.
// El tipo MIME y el tamaño ya no se guardan: se obtienen del archivo almacenado.
return new class extends Migration
{
    private const TIPO = 'Planificación';

    public function up(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->unsignedBigInteger('id_documento_docente')->nullable()->after('id_asignacion_curso');
        });

        $planificaciones = DB::table('planificaciones')
            ->join('asignaciones_cursos', 'asignaciones_cursos.id', '=', 'planificaciones.id_asignacion_curso')
            ->get(['planificaciones.id', 'planificaciones.nombre_archivo', 'planificaciones.ruta_archivo',
                'planificaciones.created_at', 'asignaciones_cursos.id_docente']);
        foreach ($planificaciones as $p) {
            $documento = DB::table('documentos_docentes')->insertGetId([
                'id_docente' => $p->id_docente,
                'tipo_documento' => self::TIPO,
                'nombre_archivo' => $p->nombre_archivo,
                'ruta_archivo' => $p->ruta_archivo,
                'fecha_subida' => $p->created_at ?? now(),
            ]);
            DB::table('planificaciones')->where('id', $p->id)->update(['id_documento_docente' => $documento]);
        }

        Schema::table('planificaciones', function (Blueprint $table) {
            $table->unsignedBigInteger('id_documento_docente')->nullable(false)->change();
            // Sin su documento la planificación no tiene sentido: si se elimina el documento, se elimina ella.
            $table->foreign('id_documento_docente')->references('id')->on('documentos_docentes')->cascadeOnDelete();
            $table->unique('id_documento_docente');
            $table->dropColumn(['nombre_archivo', 'ruta_archivo', 'tipo_mime', 'tamano_bytes']);
        });
    }

    public function down(): void
    {
        Schema::table('planificaciones', function (Blueprint $table) {
            $table->text('nombre_archivo')->nullable();
            $table->text('ruta_archivo')->nullable();
            $table->string('tipo_mime', 150)->nullable();
            $table->bigInteger('tamano_bytes')->nullable();
        });

        DB::statement("
            UPDATE planificaciones p
            SET nombre_archivo = d.nombre_archivo, ruta_archivo = d.ruta_archivo,
                tipo_mime = 'application/octet-stream', tamano_bytes = 0
            FROM documentos_docentes d
            WHERE d.id = p.id_documento_docente
        ");
        $documentos = DB::table('planificaciones')->pluck('id_documento_docente');

        Schema::table('planificaciones', function (Blueprint $table) {
            $table->dropForeign(['id_documento_docente']);
            $table->dropUnique(['id_documento_docente']);
            $table->dropColumn('id_documento_docente');
        });
        DB::table('documentos_docentes')->whereIn('id', $documentos)->delete();

        Schema::table('planificaciones', function (Blueprint $table) {
            $table->text('nombre_archivo')->nullable(false)->change();
            $table->text('ruta_archivo')->nullable(false)->change();
            $table->string('tipo_mime', 150)->nullable(false)->change();
            $table->bigInteger('tamano_bytes')->nullable(false)->change();
        });
    }
};
