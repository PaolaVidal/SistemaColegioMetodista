<?php

use App\Support\EntregasPlanificacion;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// El número de entregas de planificaciones deja de ser fijo (dos): el administrador lo define por ciclo y
// nivel. Las filas de un ciclo y nivel son sus entregas; sin filas se usa el número por defecto del nivel
// (4 en bachillerato y 3 en los demás; ver App\Support\EntregasPlanificacion).
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE entregas_planificacion DROP CONSTRAINT entregas_planificacion_entrega_check');
        DB::statement('ALTER TABLE planificaciones DROP CONSTRAINT planificaciones_entrega_check');
        Schema::table('entregas_planificacion', function (Blueprint $table) {
            $table->string('nivel', 15)->default('general');
            $table->dropUnique(['id_ciclo', 'entrega']);
            $table->unique(['id_ciclo', 'nivel', 'entrega']);
        });
        DB::statement("ALTER TABLE entregas_planificacion ADD CONSTRAINT entregas_planificacion_nivel_check CHECK (nivel IN ('general', 'bachillerato'))");
        DB::statement('ALTER TABLE entregas_planificacion ADD CONSTRAINT entregas_planificacion_entrega_check CHECK (entrega BETWEEN 1 AND 10)');
        DB::statement('ALTER TABLE planificaciones ADD CONSTRAINT planificaciones_entrega_check CHECK (entrega BETWEEN 1 AND 10)');

        // Las planificaciones subidas conservan su número de entrega y toman las nuevas fechas.
        foreach (DB::table('ciclos')->pluck('id') as $ciclo) {
            foreach (EntregasPlanificacion::NIVELES as $nivel) {
                EntregasPlanificacion::sincronizar((int) $ciclo, $nivel);
            }
        }
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE entregas_planificacion DROP CONSTRAINT entregas_planificacion_entrega_check');
        DB::statement('ALTER TABLE planificaciones DROP CONSTRAINT planificaciones_entrega_check');
        DB::table('entregas_planificacion')->where('nivel', '<>', 'general')->orWhere('entrega', '>', 2)->delete();
        Schema::table('entregas_planificacion', function (Blueprint $table) {
            $table->dropUnique(['id_ciclo', 'nivel', 'entrega']);
            $table->dropColumn('nivel');
            $table->unique(['id_ciclo', 'entrega']);
        });
        DB::statement('ALTER TABLE entregas_planificacion ADD CONSTRAINT entregas_planificacion_entrega_check CHECK (entrega IN (1, 2))');
        DB::statement('ALTER TABLE planificaciones ADD CONSTRAINT planificaciones_entrega_check CHECK (entrega IN (1, 2))');
    }
};
