<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Support\EntregasPlanificacion;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// Número y fechas de las entregas de planificaciones por ciclo y nivel (bachillerato y los demás grados).
// Las define el administrador; si no lo ha hecho, se usan las de EntregasPlanificacion. Al cambiarlas se
// actualizan las fechas de las planificaciones ya subidas.
class EntregaPlanificacionController extends Controller
{
    // GET /entregas-planificacion: entregas de cada nivel en todos los ciclos.
    public function index(Request $request)
    {
        $rol = app(ResourcePolicy::class)->rol($request->user());
        abort_unless(in_array($rol, ['administrador', 'secretaria', 'docente'], true), 403, 'No tiene permiso para esta operación.');

        $configurados = DB::table('entregas_planificacion')->distinct()->get(['id_ciclo', 'nivel'])
            ->map(fn ($e) => "{$e->id_ciclo}-{$e->nivel}")->flip();
        $respuesta = [];
        foreach (DB::table('ciclos')->orderByDesc('fecha_inicio')->pluck('id') as $ciclo) {
            foreach (EntregasPlanificacion::NIVELES as $nivel) {
                foreach (EntregasPlanificacion::deCiclo((int) $ciclo, $nivel) as $entrega => [$inicio, $fin]) {
                    $respuesta[] = [
                        'id_ciclo' => $ciclo,
                        'nivel' => $nivel,
                        'entrega' => $entrega,
                        'fecha_inicio' => $inicio,
                        'fecha_fin' => $fin,
                        'personalizada' => $configurados->has("{$ciclo}-{$nivel}"),
                    ];
                }
            }
        }

        return response()->json($respuesta);
    }

    // PUT /entregas-planificacion/{ciclo}: { nivel, entregas: [{ fecha_inicio, fecha_fin }, ...] }
    // Las entregas van en orden; cuántas se envían es el número de entregas del nivel.
    public function update(Request $request, int $ciclo)
    {
        abort_unless(app(ResourcePolicy::class)->rol($request->user()) === 'administrador', 403,
            'Solo el administrador define las entregas de planificaciones.');
        $datosCiclo = DB::table('ciclos')->where('id', $ciclo)->first(['fecha_inicio', 'fecha_fin']);
        abort_if($datosCiclo === null, 404, 'Ciclo no encontrado.');

        $datos = $request->validate([
            'nivel' => ['required', Rule::in(EntregasPlanificacion::NIVELES)],
            'entregas' => ['required', 'array', 'list', 'min:1', 'max:'.EntregasPlanificacion::MAXIMO],
            'entregas.*.fecha_inicio' => ['required', 'date_format:Y-m-d'],
            'entregas.*.fecha_fin' => ['required', 'date_format:Y-m-d'],
        ], [
            'entregas.required' => 'Indique al menos una entrega.',
            'entregas.max' => 'Se permiten como máximo '.EntregasPlanificacion::MAXIMO.' entregas.',
            'entregas.*.fecha_inicio.required' => 'Indique la fecha de inicio de cada entrega.',
            'entregas.*.fecha_fin.required' => 'Indique la fecha final de cada entrega.',
        ]);
        $this->validarFechas($datos['entregas'], (string) $datosCiclo->fecha_inicio, (string) $datosCiclo->fecha_fin);

        $nivel = $datos['nivel'];
        $cantidad = count($datos['entregas']);
        $sobrantes = EntregasPlanificacion::planificaciones($ciclo, $nivel)->where('entrega', '>', $cantidad)->count();
        if ($sobrantes > 0) {
            throw ValidationException::withMessages([
                'entregas' => "No se puede reducir a {$cantidad}: ya hay {$sobrantes} planificación(es) subida(s) en entregas posteriores.",
            ]);
        }

        DB::transaction(function () use ($ciclo, $nivel, $datos) {
            DB::table('entregas_planificacion')->where('id_ciclo', $ciclo)->where('nivel', $nivel)->delete();
            foreach ($datos['entregas'] as $indice => $rango) {
                DB::table('entregas_planificacion')->insert([
                    'id_ciclo' => $ciclo, 'nivel' => $nivel, 'entrega' => $indice + 1,
                    'fecha_inicio' => $rango['fecha_inicio'], 'fecha_fin' => $rango['fecha_fin'],
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            EntregasPlanificacion::sincronizar($ciclo, $nivel);
        });

        return $this->index($request);
    }

    // Cada entrega queda dentro del ciclo y empieza después de que termina la anterior.
    private function validarFechas(array $entregas, string $inicioCiclo, string $finCiclo): void
    {
        foreach ($entregas as $indice => $rango) {
            $numero = $indice + 1;
            $error = match (true) {
                $rango['fecha_fin'] < $rango['fecha_inicio'] => "En la {$numero}.ª entrega la fecha final es anterior a la inicial.",
                $rango['fecha_inicio'] < $inicioCiclo || $rango['fecha_fin'] > $finCiclo => "La {$numero}.ª entrega debe quedar dentro del ciclo ({$inicioCiclo} a {$finCiclo}).",
                $indice > 0 && $rango['fecha_inicio'] <= $entregas[$indice - 1]['fecha_fin'] => "La {$indice}.ª entrega debe terminar antes de que empiece la {$numero}.ª.",
                default => null,
            };
            if ($error) {
                throw ValidationException::withMessages(['entregas' => $error]);
            }
        }
    }
}
