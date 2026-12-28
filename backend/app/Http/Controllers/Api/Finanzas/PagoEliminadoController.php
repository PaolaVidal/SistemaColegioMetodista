<?php

namespace App\Http\Controllers\Api\Finanzas;

use App\Http\Controllers\Api\Support\CrudController;
use Illuminate\Support\Carbon;

// Historial de solo lectura (la ruta solo expone index). Lo escribe PagoController al eliminar un pago.
class PagoEliminadoController extends CrudController
{
    protected string $tabla = 'pagos_eliminados';

    protected function presentar(object $registro): object
    {
        $registro->eliminado_en = Carbon::parse($registro->eliminado_en)->toIso8601String();

        return $registro;
    }
}
