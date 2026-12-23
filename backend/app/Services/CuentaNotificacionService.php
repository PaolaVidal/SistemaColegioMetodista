<?php

namespace App\Services;

use App\Jobs\EnviarCredencialesCorreo;
use Illuminate\Support\Facades\DB;

// Correo de bienvenida con los datos de acceso de una cuenta nueva.
class CuentaNotificacionService
{
    // La notificación guardada lleva esta marca; la contraseña real solo viaja cifrada en el trabajo de la cola.
    public const MARCA_CONTRASENA = '[contraseña oculta]';

    public function registrar(int $usuarioId, #[\SensitiveParameter] string $contrasena, ?string $nombre = null): void
    {
        $usuario = DB::table('usuarios')->where('id', $usuarioId)->first(['nombre_usuario', 'correo']);
        // Los responsables pueden no tener correo: reciben sus datos de acceso en persona.
        if (blank($usuario?->correo)) {
            return;
        }

        $contenido = 'Hola, '.($nombre ?: $usuario->nombre_usuario).".\n\n"
            ."Se creó su cuenta en el Sistema del Colegio Metodista. Estos son sus datos de acceso:\n\n"
            ."Usuario: {$usuario->nombre_usuario}\n"
            ."Correo: {$usuario->correo}\n"
            .'Contraseña: '.self::MARCA_CONTRASENA."\n\n"
            ."Puede ingresar con su usuario o su correo en:\n"
            .rtrim(config('app.frontend_url'), '/')."/login\n\n"
            .'Por seguridad, cambie la contraseña al ingresar por primera vez: pulse su nombre en la parte inferior '
            ."izquierda del menú y elija «Cambiar contraseña». No comparta este correo.\n";

        $notificacionId = DB::table('notificaciones')->insertGetId([
            'id_usuario_destino' => $usuarioId,
            'tipo' => 'cuenta_creada',
            'canal' => 'correo',
            'asunto' => 'Sus datos de acceso al Sistema del Colegio Metodista',
            'contenido' => $contenido,
            'estado_envio' => 'pendiente',
            'created_at' => now(),
        ]);

        if (config('services.n8n.account_webhook_url')) {
            EnviarCredencialesCorreo::dispatch($notificacionId, $usuario->correo, 'cuenta_creada', $contrasena)->afterCommit();
        }
    }
}
