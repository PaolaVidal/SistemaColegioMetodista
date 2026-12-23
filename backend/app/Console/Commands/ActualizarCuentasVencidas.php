<?php

namespace App\Console\Commands;

use App\Services\CuentasCobroService;
use Illuminate\Console\Command;

class ActualizarCuentasVencidas extends Command
{
    protected $signature = 'cuentas:actualizar-vencidas';

    protected $description = 'Marca como vencidas las cuentas cuya fecha ya pasó (sin enviar avisos)';

    public function handle(CuentasCobroService $servicio): int
    {
        $this->info("Cuentas actualizadas: {$servicio->actualizarVencidas()}");

        return self::SUCCESS;
    }
}
