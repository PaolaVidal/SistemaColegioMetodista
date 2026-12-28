<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Copia de cada pago eliminado, con quién lo eliminó. Guarda textos y no llaves foráneas para que el
// historial no cambie ni impida eliminar después el arancel, la cuenta o el usuario.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pagos_eliminados', function (Blueprint $table) {
            $table->id();
            $table->text('numero_comprobante')->index();
            $table->string('estudiante', 250);
            $table->string('codigo_nie', 20)->nullable();
            $table->string('cuenta', 150);
            $table->string('concepto', 150);
            $table->decimal('monto_pago', 10, 2);
            $table->date('fecha_pago');
            $table->string('registrado_por', 150)->nullable();
            $table->string('eliminado_por', 150);
            $table->string('motivo', 255)->nullable();
            $table->timestampTz('eliminado_en')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pagos_eliminados');
    }
};
