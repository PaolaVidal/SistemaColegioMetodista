<?php

namespace App\Http\Controllers\Api\Finanzas;

use App\Http\Controllers\Api\Support\CrudController;
use App\Services\CuentasCobroService;
use App\Services\PagoNotificacionService;
use App\Support\HoraEscolar;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PagoController extends CrudController
{
    protected string $tabla = 'pagos';

    private const COMPROBANTE_AUTOMATICO = '__automatico__';

    public function store(Request $request)
    {
        // El comprobante se numera solo (REC-AAAAMMDD-0001); se ignora uno enviado a mano.
        $request->merge([
            'registrado_por' => $request->user()->id,
            'fecha_pago' => $request->input('fecha_pago', HoraEscolar::hoy()),
            'numero_comprobante' => self::COMPROBANTE_AUTOMATICO,
        ]);

        return parent::store($request);
    }

    protected function preparar(array $datos): array
    {
        if (($datos['numero_comprobante'] ?? null) === self::COMPROBANTE_AUTOMATICO) {
            $datos['numero_comprobante'] = app(CuentasCobroService::class)->siguienteComprobante();
        }

        return $datos;
    }

    // Va en la misma transacción que la eliminación: o quedan las dos cosas o ninguna.
    private function guardarEnHistorial(object $pago): void
    {
        $motivo = request()->validate(['motivo' => ['nullable', 'string', 'max:255']])['motivo'] ?? null;
        $cuenta = DB::table('cuentas_por_cobrar as c')->join('estudiantes as e', 'e.id', '=', 'c.id_estudiante')
            ->where('c.id', $pago->id_cuenta_cobrar)->first(['c.concepto', 'e.nombres', 'e.apellidos', 'e.codigo_nie']);
        DB::table('pagos_eliminados')->insert([
            'numero_comprobante' => $pago->numero_comprobante,
            'estudiante' => trim("{$cuenta->nombres} {$cuenta->apellidos}"),
            'codigo_nie' => $cuenta->codigo_nie,
            'cuenta' => $cuenta->concepto,
            'concepto' => $pago->concepto,
            'monto_pago' => $pago->monto_pago,
            'fecha_pago' => $pago->fecha_pago,
            'registrado_por' => DB::table('usuarios')->where('id', $pago->registrado_por)->value('nombre_usuario'),
            'eliminado_por' => request()->user()->nombre_usuario,
            'motivo' => $motivo,
            'eliminado_en' => now(),
        ]);
    }

    protected function reglasAdicionales(): array
    {
        return ['monto_pago' => ['min:0.01', 'decimal:0,2']];
    }

    protected function mensajesValidacion(): array
    {
        return [
            'monto_pago.min' => 'El pago debe ser de al menos $0.01.',
            'monto_pago.decimal' => 'El monto del pago admite como máximo dos decimales.',
        ];
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        if (isset($datos['fecha_pago']) && substr($datos['fecha_pago'], 0, 10) > HoraEscolar::hoy()) {
            throw ValidationException::withMessages(['fecha_pago' => 'La fecha del pago no puede ser posterior a hoy.']);
        }
        $cuentaId = $datos['id_cuenta_cobrar'] ?? $actual?->id_cuenta_cobrar;
        $monto = $datos['monto_pago'] ?? $actual?->monto_pago;
        if (! $cuentaId || ! $monto) {
            return;
        }

        $cuenta = DB::table('cuentas_por_cobrar')->where('id', $cuentaId)->lockForUpdate()->first();
        if (! $cuenta) {
            return;
        }
        if ($cuenta->estado === 'cancelado') {
            throw ValidationException::withMessages(['id_cuenta_cobrar' => 'Este cobro está cancelado porque su arancel se desactivó.']);
        }
        $otrosPagos = DB::table('pagos')->where('id_cuenta_cobrar', $cuentaId);
        if ($actual) {
            $otrosPagos->where('id', '<>', $actual->id);
        }
        $disponible = round((float) $cuenta->monto_original + (float) $cuenta->monto_mora - (float) $otrosPagos->sum('monto_pago'), 2);
        if ((float) $monto > $disponible) {
            throw ValidationException::withMessages(['monto_pago' => 'El pago supera el saldo disponible.']);
        }
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($anterior !== null && $nuevo === null) {
            $this->guardarEnHistorial($anterior);
        }
        foreach (array_unique(array_filter([$anterior?->id_cuenta_cobrar, $nuevo?->id_cuenta_cobrar])) as $cuentaId) {
            app(CuentasCobroService::class)->recalcularSaldo((int) $cuentaId);
        }

        if ($anterior === null && $nuevo !== null) {
            app(PagoNotificacionService::class)->registrar($nuevo->id);
        }
    }
}
