<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Support\Providers\RouteServiceProvider as ServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;

class RouteServiceProvider extends ServiceProvider
{
    /**
     * The path to your application's "home" route.
     *
     * Typically, users are redirected here after authentication.
     *
     * @var string
     */
    public const HOME = '/home';

    /**
     * Define your route model bindings, pattern filters, and other route configuration.
     */
    public function boot(): void
    {
        RateLimiter::for('login', function (Request $request) {
            return [
                Limit::perMinute(5)->by(hash('sha256', mb_strtolower(trim((string) $request->input('identificador', $request->input('correo')))).'|'.$request->ip())),
                Limit::perMinute(30)->by($request->ip()),
            ];
        });

        // El modelo local corre en CPU: se limita para que un usuario no lo acapare (una consulta lenta son dos solicitudes).
        RateLimiter::for('asistente', function (Request $request) {
            return Limit::perMinute(20)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(config('app.api_rate_limit'))->by($request->user()?->id ?: $request->ip());
        });

        // Un id que no es un número (o no cabe en la columna) no existe: responde 404 en lugar de un error 500.
        foreach (['registro', 'ciclo', 'asignatura', 'docente', 'estudiante', 'responsable', 'asignacion', 'evaluacion'] as $id) {
            Route::pattern($id, '[0-9]{1,9}');
        }

        $this->routes(function () {
            Route::middleware('api')
                ->prefix('api')
                ->group(base_path('routes/api.php'));

            Route::middleware('web')
                ->group(base_path('routes/web.php'));
        });
    }
}
