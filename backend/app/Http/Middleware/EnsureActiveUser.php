<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;

class EnsureActiveUser
{
    public function handle(Request $request, Closure $next)
    {
        $usuario = $request->user();
        $sesion = $request->hasSession() && ! ($usuario?->currentAccessToken() instanceof PersonalAccessToken);
        $motivo = $usuario ? $usuario->motivoSinAcceso() : 'La cuenta o sesión ya no está habilitada.';
        if ($motivo !== null || ($sesion && (int) $request->session()->get('version_sesion', -1) !== (int) $usuario->version_sesion)) {
            if ($sesion) {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
            abort($motivo === null ? 401 : 403, $motivo ?? 'La cuenta o sesión ya no está habilitada.');
        }

        return $next($request);
    }
}
