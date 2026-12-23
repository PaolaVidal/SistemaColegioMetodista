<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\Asistente\AsistenteService;
use Illuminate\Http\Request;

/** Chat del asistente virtual (solo lectura). Disponible para administración, docentes y secretaría. */
class AsistenteController extends Controller
{
    public function __construct(private AsistenteService $asistente) {}

    public function estado(Request $request)
    {
        $this->autorizar($request);

        return response()->json(['disponible' => $this->asistente->disponible(), 'modelo' => config('services.ollama.model')]);
    }

    public function chat(Request $request)
    {
        $this->autorizar($request);
        $datos = $request->validate([
            'mensajes' => ['required', 'array', 'min:1', 'max:12'],
            'mensajes.*.rol' => ['required', 'in:usuario,asistente'],
            'mensajes.*.contenido' => ['required', 'string', 'max:2000'],
            'esperar' => ['sometimes', 'boolean'],
        ]);
        abort_unless(end($datos['mensajes'])['rol'] === 'usuario', 422, 'El último mensaje debe ser del usuario.');
        abort_if(mb_strlen(end($datos['mensajes'])['contenido']) > 500, 422, 'La pregunta no puede superar 500 caracteres.');

        return response()->json($this->asistente->responder($request->user(), $datos['mensajes'], $request->boolean('esperar', true)));
    }

    private function autorizar(Request $request): void
    {
        $rol = app(ResourcePolicy::class)->rol($request->user());
        abort_unless(in_array($rol, AsistenteService::ROLES, true), 403, 'El asistente virtual no está disponible para su rol.');
    }
}
