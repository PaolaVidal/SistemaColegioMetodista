<?php

namespace App\Exceptions;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Exceptions\Handler as ExceptionHandler;
use Throwable;

class Handler extends ExceptionHandler
{
    /**
     * The list of the inputs that are never flashed to the session on validation exceptions.
     *
     * @var array<int, string>
     */
    protected $dontFlash = [
        'current_password',
        'password',
        'password_confirmation',
        'contrasena',
        'token_recuperacion',
    ];

    /**
     * Register the exception handling callbacks for the application.
     */
    public function register(): void
    {
        $this->reportable(function (Throwable $e) {
            //
        });

        // Clase 22 de PostgreSQL: el dato enviado no cabe o no es del tipo de la columna. Es un error de quien
        // envía la solicitud, no del servidor.
        $this->renderable(function (QueryException $e, $request) {
            if ($request->is('api/*') && str_starts_with((string) ($e->errorInfo[0] ?? ''), '22')) {
                return response()->json(['message' => 'Uno de los datos enviados no tiene un formato válido.'], 422);
            }
        });
    }

    protected function shouldReturnJson($request, Throwable $e)
    {
        return $request->is('api/*') || parent::shouldReturnJson($request, $e);
    }
}
