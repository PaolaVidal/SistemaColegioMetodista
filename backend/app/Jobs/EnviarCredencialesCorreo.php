<?php

namespace App\Jobs;

use App\Services\CuentaNotificacionService;
use App\Services\NotificacionCorreoService;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;

// Aviso de cuenta nueva. Va cifrado en la cola (y en failed_jobs) porque lleva la contraseña inicial.
class EnviarCredencialesCorreo extends EnviarNotificacionCorreo implements ShouldBeEncrypted
{
    public function __construct(
        int $notificacionId,
        string $correo,
        string $tipo,
        #[\SensitiveParameter] public string $contrasena,
    ) {
        parent::__construct($notificacionId, $correo, $tipo);
    }

    public function handle(NotificacionCorreoService $servicio): void
    {
        $servicio->enviar($this->notificacionId, $this->correo, $this->url(), [
            CuentaNotificacionService::MARCA_CONTRASENA => $this->contrasena,
        ]);
    }
}
