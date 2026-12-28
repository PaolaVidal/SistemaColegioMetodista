<?php

namespace App\Services;

use Closure;
use Illuminate\Support\Facades\DB;

class ContextoAuditoriaService
{
    // Debe llamarse dentro de la transacción que hace el cambio. `$operacion` describe lo que hizo la persona.
    public function establecer(int $usuarioId, string $operacion = ''): void
    {
        // SET LOCAL evita trasladar la identidad a otra transacción de la conexión.
        DB::select(
            "SELECT set_config('app.usuario_id', ?, true), set_config('app.origen', 'api', true), set_config('app.operacion', ?, true)",
            [(string) $usuarioId, $operacion],
        );
    }

    // Cambios que hace el sistema por su cuenta (vencer una cuenta, recalcular un saldo): no van a la auditoría.
    // Si algo falla, revertir la transacción también revierte el ajuste.
    public function automatico(Closure $cambios): mixed
    {
        return DB::transaction(function () use ($cambios) {
            $previo = (string) DB::selectOne("SELECT current_setting('app.automatico', true) AS valor")->valor;
            DB::select("SELECT set_config('app.automatico', '1', true)");
            $resultado = $cambios();
            DB::select("SELECT set_config('app.automatico', ?, true)", [$previo]);

            return $resultado;
        });
    }
}
