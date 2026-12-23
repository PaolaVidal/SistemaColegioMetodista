<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\RelevoDocenteService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Pasa las clases y grados de un docente a otros docentes, conservando todos sus registros.
class RelevoDocenteController extends Controller
{
    // GET /docentes/{docente}/relevo: qué tiene a cargo y quién puede tomarlo.
    public function show(Request $request, int $docente, RelevoDocenteService $servicio)
    {
        $this->autorizar($request, $docente);

        return response()->json($servicio->opciones($docente));
    }

    // POST /docentes/{docente}/relevo: { clases: [{ id, id_docente }], grados: [{ id, id_docente }] }
    public function store(Request $request, int $docente, RelevoDocenteService $servicio)
    {
        $this->autorizar($request, $docente);
        $datos = $request->validate([
            'clases' => ['present', 'array'],
            'clases.*.id' => ['required', 'integer', 'distinct'],
            'clases.*.id_docente' => ['required', 'integer', 'not_in:'.$docente],
            'grados' => ['present', 'array'],
            'grados.*.id' => ['required', 'integer', 'distinct'],
            'grados.*.id_docente' => ['required', 'integer', 'not_in:'.$docente],
        ]);
        $servicio->aplicar($docente, $datos['clases'], $datos['grados'], $request->user()->id);

        return response()->json($servicio->opciones($docente));
    }

    private function autorizar(Request $request, int $docente): void
    {
        abort_unless($request->user()->activo && app(ResourcePolicy::class)->rol($request->user()) === 'administrador', 403,
            'Solo el administrador puede reasignar docentes.');
        abort_if(DB::table('docente')->where('id', $docente)->doesntExist(), 404, 'Docente no encontrado.');
    }
}
