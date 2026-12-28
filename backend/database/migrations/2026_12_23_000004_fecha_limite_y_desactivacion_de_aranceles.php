<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Los aranceles de pago único tienen una fecha límite propia en lugar de un día del mes, con un plazo para
// quien se matricula después de esa fecha. Un arancel se puede desactivar: sus cobros sin pagar quedan
// cancelados (no se eliminan) y vuelven a cobrarse si se activa otra vez.
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE aranceles_base ADD COLUMN fecha_vencimiento date NULL');
        DB::statement('ALTER TABLE aranceles_base ADD COLUMN dias_plazo smallint NOT NULL DEFAULT 15');
        DB::statement('ALTER TABLE aranceles_base ADD COLUMN activo boolean NOT NULL DEFAULT true');
        DB::statement('ALTER TABLE aranceles_base ADD CONSTRAINT chk_aranceles_plazo CHECK (dias_plazo BETWEEN 1 AND 365)');
        // Los únicos existentes conservan la fecha que ya usaban: su día, en el primer mes del ciclo.
        DB::statement("
            UPDATE aranceles_base a SET fecha_vencimiento = (date_trunc('month', c.fecha_inicio)
                + (LEAST(a.dia_vencimiento_mes, extract(day FROM date_trunc('month', c.fecha_inicio) + interval '1 month - 1 day')) - 1)
                * interval '1 day')::date
            FROM ciclos c WHERE c.id = a.id_ciclo AND a.tipo_cobro = 'unico'");
        DB::statement('ALTER TABLE cuentas_por_cobrar DROP CONSTRAINT cuentas_por_cobrar_estado_check');
        DB::statement("ALTER TABLE cuentas_por_cobrar ADD CONSTRAINT cuentas_por_cobrar_estado_check CHECK (estado IN ('pendiente', 'pagado', 'vencido', 'cancelado'))");
    }

    public function down(): void
    {
        DB::statement("
            UPDATE cuentas_por_cobrar c SET estado = 'pendiente', saldo_pendiente = GREATEST(0, c.monto_original + coalesce(c.monto_mora, 0)
                - coalesce((SELECT sum(p.monto_pago) FROM pagos p WHERE p.id_cuenta_cobrar = c.id), 0))
            WHERE c.estado = 'cancelado'");
        DB::statement('ALTER TABLE cuentas_por_cobrar DROP CONSTRAINT cuentas_por_cobrar_estado_check');
        DB::statement("ALTER TABLE cuentas_por_cobrar ADD CONSTRAINT cuentas_por_cobrar_estado_check CHECK (estado IN ('pendiente', 'pagado', 'vencido'))");
        DB::statement('ALTER TABLE aranceles_base DROP COLUMN activo, DROP COLUMN dias_plazo, DROP COLUMN fecha_vencimiento');
    }
};
