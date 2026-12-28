<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

class NotificacionCorreoService
{
    /** @param  array<string, string>  $secretos  marca en el contenido guardado => valor que solo va en el correo */
    public function enviar(int $notificacionId, string $correo, string $url, #[\SensitiveParameter] array $secretos = []): void
    {
        $notificacion = DB::table('notificaciones')->where('id', $notificacionId)->first();
        if (! $notificacion || $notificacion->estado_envio === 'enviado') {
            return;
        }

        try {
            Http::connectTimeout(2)->timeout(30)->acceptJson()->post($url, [
                'notificacion_id' => $notificacionId,
                'correo' => $correo,
                'asunto' => $notificacion->asunto,
                'contenido' => strtr((string) $notificacion->contenido, $secretos),
            ])->throw();
            DB::table('notificaciones')->where('id', $notificacionId)->update([
                'estado_envio' => 'enviado',
                'fecha_envio' => now('America/El_Salvador')->toDateString(),
            ]);
        } catch (Throwable $exception) {
            Log::warning('No se pudo enviar la notificación por correo a n8n; se reintentará.', [
                'notificacion_id' => $notificacionId,
                'error' => $exception->getMessage(),
            ]);
            throw $exception;
        }
    }
}
