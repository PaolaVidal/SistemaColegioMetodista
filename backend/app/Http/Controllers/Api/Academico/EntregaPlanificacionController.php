<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Support\EntregasPlanificacion;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Fechas de las dos entregas de planificaciones por ciclo. Las define el administrador; si un ciclo no
// las tiene, cada entrega cubre su mitad del ciclo. Al cambiarlas se actualizan las fechas de las
// planificaciones ya subidas en ese ciclo.
class EntregaPlanificacionController extends Controller
{
    // GET /entregas-planificacion: rangos de cada entrega en todos los ciclos.
    public function index(Request $request)
    {
        $rol = app(ResourcePolicy::class)->rol($request->user());
        abort_unless(in_array($rol, ['administrador', 'secretaria', 'docente'], true), 403, 'No tiene permiso para esta operación.');

        $configuradas = DB::table('entregas_planificacion')->get()->keyBy(fn ($e) => "{$e->id_ciclo}-{$e->entrega}");

        return response()->json(DB::table('ciclos')->orderByDesc('fecha_inicio')->pluck('id')->flatMap(
            fn ($ciclo) => array_map(function ($entrega) use ($ciclo, $configuradas) {
                [$inicio, $fin] = EntregasPlanificacion::rango((int) $ciclo, $entrega);

                return [
                    'id_ciclo' => $ciclo,
                    'entrega' => $entrega,
                    'fecha_inicio' => $inicio,
                    'fecha_fin' => $fin,
                    'personalizada' => $configuradas->has("{$ciclo}-{$entrega}"),
                ];
            }, EntregasPlanificacion::ENTREGAS)
        )->values());
    }

    // PUT /entregas-planificacion/{ciclo}: { entregas: [{ entrega, fecha_inicio, fecha_fin }, ...] }
    public function update(Request $request, int $ciclo)
    {
        $this->exigirAdministrador($request);
        $datosCiclo = DB::table('ciclos')->where('id', $ciclo)->first(['fecha_inicio', 'fecha_fin']);
        abort_if($datosCiclo === null, 404, 'Ciclo no encontrado.');

        $datos = $request->validate([
            'entregas' => ['required', 'array', 'size:2'],
            'entregas.*.entrega' => ['required', 'integer', 'distinct', 'in:1,2'],
            'entregas.*.fecha_inicio' => ['required', 'date_format:Y-m-d'],
            'entregas.*.fecha_fin' => ['required', 'date_format:Y-m-d'],
        ], [
            'entregas.size' => 'Indique las fechas de las dos entregas.',
            'entregas.*.fecha_inicio.required' => 'Indique la fecha de inicio de cada entrega.',
            'entregas.*.fecha_fin.required' => 'Indique la fecha final de cada entrega.',
        ]);
        $porEntrega = collect($datos['entregas'])->keyBy('entrega');
        $inicioCiclo = (string) $datosCiclo->fecha_inicio;
        $finCiclo = (string) $datosCiclo->fecha_fin;

        foreach ($porEntrega as $entrega => $rango) {
            if ($rango['fecha_fin'] < $rango['fecha_inicio']) {
                throw ValidationException::withMessages(['entregas' => "En la {$entrega}.ª entrega la fecha final es anterior a la inicial."]);
            }
            if ($rango['fecha_inicio'] < $inicioCiclo || $rango['fecha_fin'] > $finCiclo) {
                throw ValidationException::withMessages([
                    'entregas' => "La {$entrega}.ª entrega debe quedar dentro del ciclo ({$inicioCiclo} a {$finCiclo}).",
                ]);
            }
        }
        if ($porEntrega[1]['fecha_fin'] >= $porEntrega[2]['fecha_inicio']) {
            throw ValidationException::withMessages(['entregas' => 'La 1.ª entrega debe terminar antes de que empiece la 2.ª.']);
        }

        DB::transaction(function () use ($ciclo, $porEntrega) {
            foreach ($porEntrega as $entrega => $rango) {
                DB::table('entregas_planificacion')->updateOrInsert(
                    ['id_ciclo' => $ciclo, 'entrega' => $entrega],
                    ['fecha_inicio' => $rango['fecha_inicio'], 'fecha_fin' => $rango['fecha_fin'], 'updated_at' => now(), 'created_at' => now()],
                );
            }
            $this->sincronizarPlanificaciones($ciclo);
        });

        return $this->index($request);
    }

    // DELETE /entregas-planificacion/{ciclo}: vuelve a las mitades del ciclo.
    public function destroy(Request $request, int $ciclo)
    {
        $this->exigirAdministrador($request);
        DB::transaction(function () use ($ciclo) {
            DB::table('entregas_planificacion')->where('id_ciclo', $ciclo)->delete();
            $this->sincronizarPlanificaciones($ciclo);
        });

        return $this->index($request);
    }

    private function exigirAdministrador(Request $request): void
    {
        abort_unless(app(ResourcePolicy::class)->rol($request->user()) === 'administrador', 403, 'Solo el administrador define las fechas de las entregas.');
    }

    // Las planificaciones del ciclo toman las fechas vigentes de su entrega.
    private function sincronizarPlanificaciones(int $ciclo): void
    {
        foreach (EntregasPlanificacion::ENTREGAS as $entrega) {
            [$inicio, $fin] = EntregasPlanificacion::rango($ciclo, $entrega);
            DB::table('planificaciones')
                ->where('entrega', $entrega)
                ->whereIn('id_asignacion_curso', DB::table('asignaciones_cursos')->select('id')->where('id_ciclo', $ciclo))
                ->update(['fecha_inicio' => $inicio, 'fecha_fin' => $fin]);
        }
    }
}
