<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

// Entregas de planificaciones de cada ciclo. El administrador define cuántas son y sus fechas por nivel
// (tabla entregas_planificacion: una fila por entrega). Si no lo ha hecho, son 4 en bachillerato y 3 en los
// demás grados, y el ciclo se reparte entre ellas en partes iguales.
class EntregasPlanificacion
{
    public const GENERAL = 'general';

    public const BACHILLERATO = 'bachillerato';

    public const NIVELES = [self::GENERAL, self::BACHILLERATO];

    public const POR_DEFECTO = [self::GENERAL => 3, self::BACHILLERATO => 4];

    public const MAXIMO = 10;

    // El nivel se reconoce por el nombre del grado, igual que nivelDeGrado() en el frontend.
    public static function nivelDeGrado(string $grado): string
    {
        return preg_match('/bach/i', $grado) ? self::BACHILLERATO : self::GENERAL;
    }

    /** @return array<int, array{0: string, 1: string}> número de entrega => fechas Y-m-d de inicio y fin */
    public static function deCiclo(int $ciclo, string $nivel): array
    {
        $configuradas = DB::table('entregas_planificacion')
            ->where('id_ciclo', $ciclo)->where('nivel', $nivel)->orderBy('entrega')->get();
        if ($configuradas->isNotEmpty()) {
            return $configuradas->mapWithKeys(
                fn ($e) => [(int) $e->entrega => [(string) $e->fecha_inicio, (string) $e->fecha_fin]]
            )->all();
        }

        return self::repartir($ciclo, self::POR_DEFECTO[$nivel]);
    }

    /** @return array<int, array{0: string, 1: string}> entregas de la clase, según el nivel de su grado */
    public static function deClase(int $asignacion): array
    {
        $clase = DB::table('asignaciones_cursos as a')
            ->join('secciones as s', 's.id', '=', 'a.id_seccion')->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('a.id', $asignacion)->first(['a.id_ciclo', 'g.nombre']);

        return self::deCiclo((int) $clase->id_ciclo, self::nivelDeGrado($clase->nombre));
    }

    // Planificaciones subidas en las clases de un ciclo y nivel.
    public static function planificaciones(int $ciclo, string $nivel): Builder
    {
        return DB::table('planificaciones')->whereIn('id_asignacion_curso', DB::table('asignaciones_cursos as a')
            ->join('secciones as s', 's.id', '=', 'a.id_seccion')->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('a.id_ciclo', $ciclo)
            ->where('g.nombre', $nivel === self::BACHILLERATO ? 'ilike' : 'not ilike', '%bach%')
            ->select('a.id'));
    }

    // Las planificaciones ya subidas toman las fechas vigentes de su entrega.
    public static function sincronizar(int $ciclo, string $nivel): void
    {
        foreach (self::deCiclo($ciclo, $nivel) as $entrega => [$inicio, $fin]) {
            self::planificaciones($ciclo, $nivel)->where('entrega', $entrega)
                ->update(['fecha_inicio' => $inicio, 'fecha_fin' => $fin]);
        }
    }

    // Reparte los días del ciclo en partes iguales; mismo cálculo que repartirCiclo() en el frontend.
    private static function repartir(int $ciclo, int $cantidad): array
    {
        $datos = DB::table('ciclos')->where('id', $ciclo)->first(['fecha_inicio', 'fecha_fin']);
        $inicio = CarbonImmutable::parse($datos->fecha_inicio)->startOfDay();
        $dias = (int) $inicio->diffInDays(CarbonImmutable::parse($datos->fecha_fin)->startOfDay()) + 1;
        $entregas = [];
        foreach (range(1, $cantidad) as $entrega) {
            $entregas[$entrega] = [
                $inicio->addDays(intdiv($dias * ($entrega - 1), $cantidad))->toDateString(),
                $inicio->addDays(intdiv($dias * $entrega, $cantidad) - 1)->toDateString(),
            ];
        }

        return $entregas;
    }
}
