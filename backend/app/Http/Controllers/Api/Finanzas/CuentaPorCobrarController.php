<?php

namespace App\Http\Controllers\Api\Finanzas;

use App\Http\Controllers\Api\Support\CrudController;
use App\Services\CuentasCobroService;
use App\Services\MoraNotificacionService;
use Illuminate\Http\Request;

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

    protected function reglasAdicionales(): array
    {
        return [
            'monto_original' => ['min:0'],
            'monto_mora' => ['min:0'],
            'saldo_pendiente' => ['min:0'],
            'estado' => ['in:pendiente,pagado,vencido'],
        ];
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($nuevo) {
            app(MoraNotificacionService::class)->evaluar($nuevo->id);
        }
    }
}
