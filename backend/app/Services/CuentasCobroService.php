<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Reglas de cobro: generación de cuentas por arancel, descuentos y saldos.
class CuentasCobroService
{
    public function __construct(private ContextoAuditoriaService $auditoria) {}

    private const MESES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
        'septiembre', 'octubre', 'noviembre', 'diciembre'];

    public function hoy(): Carbon
    {
        return Carbon::today('America/El_Salvador');
    }

    // Monto que paga el estudiante por el arancel: el ajustado por su descuento o el estándar.
    public function montoParaEstudiante(object $arancel, int $estudiante): float
    {
        $descuento = DB::table('descuentos_alumnos')
            ->where('id_estudiante', $estudiante)->where('id_arancel', $arancel->id)->first();

        return round((float) ($descuento ? $descuento->monto_fijo_ajustado : $arancel->monto_estandar), 2);
    }

    // Cuotas a cobrar: una por mes restante del ciclo para los aranceles mensuales, y una para los únicos, que
    // vence en su fecha límite. Quien se matricula después de esa fecha tiene los días de plazo del arancel.
    // En los mensuales, si el ciclo está en curso se cobra desde el mes actual, y una cuota cuyo día de vencimiento ya
    // pasó vence el día de la matrícula (no nace vencida). Si no, se cobra desde el inicio del ciclo.
    // `$primerMes` se usa al asignar un arancel a estudiantes ya matriculados: se cobra desde ese mes, y lo que ya
    // venció recibe los días de plazo del arancel para no nacer vencido.
    public function cuotas(object $arancel, object $ciclo, ?Carbon $primerMes = null): array
    {
        $hoy = $this->hoy();
        $inicio = Carbon::parse($ciclo->fecha_inicio)->startOfMonth();
        $fin = Carbon::parse($ciclo->fecha_fin);
        $enCurso = $hoy->betweenIncluded(Carbon::parse($ciclo->fecha_inicio), $fin);
        $desde = $primerMes?->copy()->startOfMonth() ?? ($enCurso ? $hoy->copy()->startOfMonth() : $inicio);
        $anio = Carbon::parse($ciclo->fecha_inicio)->year;
        $vencimiento = function (Carbon $mes) use ($arancel, $enCurso, $hoy, $primerMes): string {
            $vence = $this->diaDelMes($mes, (int) $arancel->dia_vencimiento_mes);

            if ($primerMes && $vence->lessThan($hoy)) {
                return $hoy->copy()->addDays((int) $arancel->dias_plazo)->toDateString();
            }

            return ($enCurso && $vence->lessThan($hoy) ? $hoy : $vence)->toDateString();
        };

        if ($arancel->tipo_cobro !== 'mensual') {
            $limite = $arancel->fecha_vencimiento ?? $vencimiento($desde);
            if ($limite < $hoy->toDateString()) {
                $limite = $hoy->copy()->addDays((int) $arancel->dias_plazo)->toDateString();
            }

            return [['concepto' => "{$arancel->nombre_concepto} {$anio}", 'vence' => $limite]];
        }

        $cuotas = [];
        for ($mes = $desde->copy(); $mes->lessThanOrEqualTo($fin); $mes->addMonthNoOverflow()) {
            $periodo = self::MESES[$mes->month]." {$mes->year}";
            $cuotas[] = [
                'concepto' => "{$arancel->nombre_concepto} de {$periodo}",
                'periodo' => $periodo,
                'vence' => $vencimiento($mes),
            ];
        }

        return $cuotas;
    }

    // Crea las cuentas por cobrar del arancel para el estudiante (sin duplicar las ya emitidas).
    public function generar(int $estudiante, object $arancel): array
    {
        return array_map(
            fn (array $cuenta) => DB::table('cuentas_por_cobrar')->insertGetId($cuenta),
            $this->cuentasNuevas([$estudiante], $arancel),
        );
    }

    // Cobra el arancel a estudiantes ya matriculados. Con `$simular` solo calcula lo que se crearía.
    public function asignar(object $arancel, array $estudiantes, ?Carbon $primerMes, bool $simular = false): array
    {
        $cuentas = $this->cuentasNuevas($estudiantes, $arancel, $primerMes ?? $this->hoy());
        if (! $simular) {
            foreach (array_chunk($cuentas, 500) as $lote) {
                DB::table('cuentas_por_cobrar')->insert($lote);
            }
        }
        $afectados = count(array_unique(array_column($cuentas, 'id_estudiante')));
        $vencen = array_column($cuentas, 'fecha_vencimiento');

        return [
            'estudiantes' => $afectados,
            'ya_asignados' => count($estudiantes) - $afectados,
            'cobros' => count($cuentas),
            'total' => round(array_sum(array_column($cuentas, 'monto_original')), 2),
            'primer_vencimiento' => $vencen ? min($vencen) : null,
            'ultimo_vencimiento' => $vencen ? max($vencen) : null,
        ];
    }

    // Cuentas que faltan por emitir. Un arancel único se cobra una vez por estudiante y uno mensual, una vez por mes,
    // aunque después se le haya cambiado el nombre.
    private function cuentasNuevas(array $estudiantes, object $arancel, ?Carbon $primerMes = null): array
    {
        $ciclo = DB::table('ciclos')->where('id', $arancel->id_ciclo)->first();
        $cuotas = $this->cuotas($arancel, $ciclo, $primerMes);
        $emitidas = DB::table('cuentas_por_cobrar')->where('id_arancel', $arancel->id)
            ->whereIn('id_estudiante', $estudiantes)->get(['id_estudiante', 'concepto'])->groupBy('id_estudiante');
        $descuentos = DB::table('descuentos_alumnos')->where('id_arancel', $arancel->id)
            ->whereIn('id_estudiante', $estudiantes)->pluck('monto_fijo_ajustado', 'id_estudiante');
        $hoy = $this->hoy()->toDateString();
        $cuentas = [];
        foreach ($estudiantes as $estudiante) {
            $conceptos = ($emitidas[$estudiante] ?? collect())->pluck('concepto');
            $monto = round((float) ($descuentos[$estudiante] ?? $arancel->monto_estandar), 2);
            foreach ($cuotas as $cuota) {
                $yaEmitida = $arancel->tipo_cobro === 'mensual'
                    ? $conceptos->contains(fn ($c) => $c === $cuota['concepto'] || str_ends_with($c, " de {$cuota['periodo']}"))
                    : $conceptos->isNotEmpty();
                if ($yaEmitida) {
                    continue;
                }
                $cuentas[] = [
                    'id_estudiante' => $estudiante,
                    'id_arancel' => $arancel->id,
                    'concepto' => $cuota['concepto'],
                    'monto_original' => $monto,
                    'monto_mora' => 0,
                    'saldo_pendiente' => $monto,
                    'fecha_emision' => $hoy,
                    'fecha_vencimiento' => $cuota['vence'],
                    'estado' => $cuota['vence'] < $hoy ? 'vencido' : 'pendiente',
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            }
        }

        return $cuentas;
    }

    // Aplica el monto vigente (con o sin descuento) a las cuentas aún no pagadas del estudiante para ese arancel.
    public function aplicarDescuento(int $estudiante, int $idArancel): void
    {
        $arancel = DB::table('aranceles_base')->where('id', $idArancel)->first();
        if (! $arancel) {
            return;
        }
        $monto = $this->montoParaEstudiante($arancel, $estudiante);
        $cuentas = DB::table('cuentas_por_cobrar')->where('id_estudiante', $estudiante)
            ->where('id_arancel', $idArancel)->where('estado', '!=', 'pagado')->lockForUpdate()->pluck('id');
        $this->auditoria->automatico(function () use ($cuentas, $monto) {
            foreach ($cuentas as $id) {
                DB::table('cuentas_por_cobrar')->where('id', $id)->update(['monto_original' => $monto]);
                $this->recalcularSaldo($id);
            }
        });
    }

    // El recálculo no va a la auditoría: allí queda el pago, descuento o activación que lo causó.
    // Saldo = monto + mora - abonos; el estado se deduce del saldo y del vencimiento.
    public function recalcularSaldo(int $cuentaId): void
    {
        $cuenta = DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->lockForUpdate()->first();
        if (! $cuenta) {
            return;
        }
        // Una cuenta cancelada no se cobra; su saldo se calcula de nuevo si el arancel se activa otra vez.
        if ($cuenta->estado === 'cancelado') {
            return;
        }
        $abonado = (float) DB::table('pagos')->where('id_cuenta_cobrar', $cuentaId)->sum('monto_pago');
        $saldo = max(0, round((float) $cuenta->monto_original + (float) $cuenta->monto_mora - $abonado, 2));
        $estado = $saldo <= 0 ? 'pagado' : ($cuenta->fecha_vencimiento < $this->hoy()->toDateString() ? 'vencido' : 'pendiente');
        $this->auditoria->automatico(fn () => DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->update([
            'saldo_pendiente' => $saldo,
            'estado' => $estado,
            'updated_at' => now(),
        ]));
    }

    /**
     * Pasa a "vencido" las cuentas pendientes cuya fecha ya pasó y les suma su recargo por mora.
     * Se ejecuta al consultar las cuentas y cada hora, para no depender de la revisión diaria.
     * No envía avisos: de eso se encarga mora:revisar.
     */
    public function actualizarVencidas(): int
    {
        $vencidas = fn () => DB::table('cuentas_por_cobrar')->where('estado', 'pendiente')
            ->where('saldo_pendiente', '>', 0)->where('fecha_vencimiento', '<', $this->hoy()->toDateString());
        $total = 0;
        foreach ($vencidas()->pluck('id') as $id) {
            $total += $this->auditoria->automatico(function () use ($vencidas, $id) {
                // Se repite la condición: otra consulta simultánea pudo actualizarla antes.
                $cambio = $vencidas()->where('id', $id)->update(['estado' => 'vencido', 'updated_at' => now()]);
                if ($cambio) {
                    $this->aplicarMora($id);
                }

                return $cambio;
            });
        }

        return $total;
    }

    // Al vencer una cuenta se le suma una sola vez el recargo por mora de su arancel.
    // Solo se suma al saldo: recalcularlo alteraría cuentas antiguas con abonos sin registrar.
    public function aplicarMora(int $cuentaId): void
    {
        $cuenta = DB::table('cuentas_por_cobrar as c')->join('aranceles_base as a', 'a.id', '=', 'c.id_arancel')
            ->where('c.id', $cuentaId)->first(['c.monto_mora', 'a.recargo_mora']);
        if ($cuenta && (float) $cuenta->monto_mora <= 0 && (float) $cuenta->recargo_mora > 0) {
            DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->where('saldo_pendiente', '>', 0)->update([
                'monto_mora' => $cuenta->recargo_mora,
                'saldo_pendiente' => DB::raw('saldo_pendiente + '.(float) $cuenta->recargo_mora),
                'updated_at' => now(),
            ]);
        }
    }

    // Nueva fecha de vencimiento para una cuenta sin pagar. Quita el recargo por mora ya sumado; si tampoco se
    // paga en la nueva fecha, se vuelve a sumar. También reinicia los avisos por correo.
    public function reagendar(int $cuentaId, string $fecha): void
    {
        $cuenta = DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->lockForUpdate()->first();
        if (! in_array($cuenta?->estado, ['pendiente', 'vencido'], true)) {
            throw ValidationException::withMessages(['dias' => 'Solo se puede reagendar un cobro pendiente o vencido.']);
        }
        $saldo = $this->saldoSinMora($cuenta);
        if ($saldo <= 0) {
            throw ValidationException::withMessages(['dias' => 'De este cobro solo falta el recargo por mora, por eso no se puede reagendar.']);
        }
        DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->update([
            'fecha_vencimiento' => $fecha, 'monto_mora' => 0, 'saldo_pendiente' => $saldo,
            'estado' => 'pendiente', 'updated_at' => now(),
        ]);
        DB::table('alertas_mora')->where('id_cuenta_cobrar', $cuentaId)->delete();
    }

    // Pasa los cobros sin pagar de un arancel único a su nueva fecha límite.
    public function reagendarArancel(int $idArancel, string $fecha): void
    {
        $cuentas = DB::table('cuentas_por_cobrar')->where('id_arancel', $idArancel)
            ->whereIn('estado', ['pendiente', 'vencido'])->orderBy('id')->lockForUpdate()->get();
        foreach ($cuentas as $cuenta) {
            if ($this->saldoSinMora($cuenta) > 0) {
                $this->reagendar($cuenta->id, $fecha);
            }
        }
        $this->actualizarVencidas();
    }

    // Al desactivar un arancel, lo que falta por pagar deja de cobrarse. Los pagos recibidos se conservan.
    public function cancelarCobros(int $idArancel): int
    {
        return DB::table('cuentas_por_cobrar')->where('id_arancel', $idArancel)->whereIn('estado', ['pendiente', 'vencido'])
            ->update(['estado' => 'cancelado', 'saldo_pendiente' => 0, 'updated_at' => now()]);
    }

    public function restaurarCobros(int $idArancel): int
    {
        $cuentas = DB::table('cuentas_por_cobrar')->where('id_arancel', $idArancel)->where('estado', 'cancelado')->pluck('id');
        DB::table('cuentas_por_cobrar')->whereIn('id', $cuentas)->update(['estado' => 'pendiente']);
        foreach ($cuentas as $id) {
            $this->recalcularSaldo($id);
        }
        // Las que vencieron mientras estaban canceladas reciben su recargo, como cualquier cuenta vencida.
        foreach (DB::table('cuentas_por_cobrar')->whereIn('id', $cuentas)->where('estado', 'vencido')->pluck('id') as $id) {
            $this->auditoria->automatico(fn () => $this->aplicarMora($id));
        }

        return $cuentas->count();
    }

    private function saldoSinMora(object $cuenta): float
    {
        return round((float) $cuenta->saldo_pendiente - (float) $cuenta->monto_mora, 2);
    }

    // Número de comprobante: REC-AAAAMMDD-0001, correlativo por día.
    // Cuenta también los pagos eliminados: su comprobante ya pudo entregarse y no se repite.
    public function siguienteComprobante(?Carbon $fecha = null): string
    {
        $prefijo = 'REC-'.($fecha ?? $this->hoy())->format('Ymd').'-';
        DB::select('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefijo]);
        $ultimo = DB::query()->fromSub(DB::table('pagos')->select('numero_comprobante')
            ->unionAll(DB::table('pagos_eliminados')->select('numero_comprobante')), 'comprobantes')
            ->where('numero_comprobante', 'like', $prefijo.'%')
            ->selectRaw('max(substring(numero_comprobante from '.(strlen($prefijo) + 1).')::int) as n')
            ->value('n');

        return $prefijo.str_pad((string) ((int) $ultimo + 1), 4, '0', STR_PAD_LEFT);
    }

    private function diaDelMes(Carbon $mes, int $dia): Carbon
    {
        return $mes->copy()->startOfMonth()->day(min($dia, $mes->daysInMonth));
    }
}
