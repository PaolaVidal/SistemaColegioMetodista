<?php

namespace App\Http\Controllers\Api\Finanzas;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use App\Services\ContextoAuditoriaService;
use App\Services\CuentasCobroService;
use App\Services\MoraNotificacionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CuentaPorCobrarController extends CrudController
{
    protected string $tabla = 'cuentas_por_cobrar';

    // Las cuentas se muestran siempre con su estado al día.
    public function index(Request $request)
    {
        app(CuentasCobroService::class)->actualizarVencidas();

        return parent::index($request);
    }

    public function show(int $registro)
    {
        app(CuentasCobroService::class)->actualizarVencidas();

        return parent::show($registro);
    }

    // Da más días para pagar: se cuentan desde hoy o, si aún no vence, desde su fecha de vencimiento.
    public function reagendar(Request $request, int $registro, CuentasCobroService $cobros)
    {
        app(ResourcePolicy::class)->autorizar($request->user(), $this->tabla, 'U');
        $dias = (int) $request->validate(['dias' => ['required', 'integer', 'min:1', 'max:365']], [
            'dias.*' => 'Indique entre 1 y 365 días.',
        ])['dias'];
        $cobros->actualizarVencidas();
        DB::transaction(function () use ($request, $registro, $dias, $cobros) {
            app(ContextoAuditoriaService::class)->establecer($request->user()->id, 'Reagendó un cobro');
            $cuenta = $this->buscar($registro);
            $desde = $cobros->hoy()->max($cuenta->fecha_vencimiento);
            $cobros->reagendar($registro, $desde->copy()->addDays($dias)->toDateString());
        });

        return response()->json($this->presentar($this->buscar($registro)));
    }

    // Quita a un estudiante un cobro asignado por error. Con `todas`, también las demás cuotas sin pagar del mismo
    // arancel. Un cobro con pagos no se quita.
    public function quitar(Request $request, int $registro)
    {
        app(ResourcePolicy::class)->autorizar($request->user(), $this->tabla, 'D');
        $todas = (bool) ($request->validate(['todas' => ['sometimes', 'boolean']])['todas'] ?? false);

        $quitados = DB::transaction(function () use ($request, $registro, $todas) {
            app(ContextoAuditoriaService::class)->establecer($request->user()->id, 'Quitó un cobro');
            $cuenta = DB::table('cuentas_por_cobrar')->where('id', $registro)->lockForUpdate()->first();
            abort_if($cuenta === null, 404, 'Registro no encontrado.');
            if (DB::table('pagos')->where('id_cuenta_cobrar', $registro)->exists()) {
                throw ValidationException::withMessages(['cuenta' => 'Este cobro ya tiene pagos registrados. Si fueron un error, elimínelos primero.']);
            }
            $ids = [$registro];
            if ($todas) {
                $ids = DB::table('cuentas_por_cobrar as c')->where('c.id_estudiante', $cuenta->id_estudiante)
                    ->where('c.id_arancel', $cuenta->id_arancel)->whereIn('c.estado', ['pendiente', 'vencido'])
                    ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('pagos as p')->whereColumn('p.id_cuenta_cobrar', 'c.id'))
                    ->lockForUpdate()->pluck('c.id')->push($registro)->unique()->all();
            }

            return DB::table('cuentas_por_cobrar')->whereIn('id', $ids)->delete();
        });

        return response()->json(['quitados' => $quitados]);
    }

    // El saldo y el estado salen siempre de los pagos y del vencimiento: nadie los escribe a mano.
    public function store(Request $request)
    {
        $this->rechazarCalculados($request);
        $request->merge(['saldo_pendiente' => 0]);

        return parent::store($request);
    }

    public function update(Request $request, int $registro)
    {
        $this->rechazarCalculados($request);

        return parent::update($request, $registro);
    }

    private function rechazarCalculados(Request $request): void
    {
        $request->validate(['saldo_pendiente' => ['prohibited'], 'estado' => ['prohibited']], [
            'saldo_pendiente.prohibited' => 'El saldo se calcula con los pagos registrados y no se puede cambiar a mano.',
            'estado.prohibited' => 'El estado se calcula con los pagos y el vencimiento, y no se puede cambiar a mano.',
        ]);
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        if ($actual === null) {
            return;
        }
        $total = (float) ($datos['monto_original'] ?? $actual->monto_original) + (float) ($datos['monto_mora'] ?? $actual->monto_mora);
        if (round($total, 2) < round((float) DB::table('pagos')->where('id_cuenta_cobrar', $actual->id)->sum('monto_pago'), 2)) {
            throw ValidationException::withMessages(['monto_original' => 'El monto no puede ser menor que lo que ya se pagó.']);
        }
    }

    protected function reglasAdicionales(): array
    {
        return [
            'monto_original' => ['min:0'],
            'monto_mora' => ['min:0'],
        ];
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($nuevo) {
            app(CuentasCobroService::class)->recalcularSaldo($nuevo->id);
            app(MoraNotificacionService::class)->evaluar($nuevo->id);
        }
    }
}
