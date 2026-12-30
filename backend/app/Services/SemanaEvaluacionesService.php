<?php

namespace App\Services;

use App\Support\HoraEscolar;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

// Horario de la semana de evaluaciones. Solo hay uno vigente: el de la semana en curso o el de una próxima.
// Al terminar el viernes deja de mostrarse solo y el administrador puede crear el siguiente.
class SemanaEvaluacionesService
{
    public const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];

    /** Lunes más antiguo cuya semana (de lunes a viernes) todavía no ha terminado. */
    public static function primerLunes(): string
    {
        $hoy = Carbon::parse(HoraEscolar::hoy());

        return ($hoy->isWeekend() ? $hoy->next(Carbon::MONDAY) : $hoy->startOfWeek(Carbon::MONDAY))->toDateString();
    }

    public function vigente(): ?array
    {
        $semana = $this->filaVigente();
        if (! $semana) {
            return null;
        }

        return [
            'fecha_inicio' => $semana->fecha_inicio,
            'visible' => (bool) $semana->visible,
            'grados' => DB::table('semana_evaluaciones_grados')->where('id_semana', $semana->id)->orderBy('id_grado')->pluck('id_grado'),
            'bloques' => $this->bloques($semana->id),
        ];
    }

    /** Lo que ve un estudiante de ese grado: null si no hay semana vigente, está oculta o no es para su grado. */
    public function paraGrado(int $grado): ?array
    {
        $semana = $this->filaVigente();
        if (! $semana?->visible || DB::table('semana_evaluaciones_grados')
            ->where(['id_semana' => $semana->id, 'id_grado' => $grado])->doesntExist()) {
            return null;
        }

        return ['fecha_inicio' => $semana->fecha_inicio, 'bloques' => $this->bloques($semana->id)];
    }

    /** Lo que ven los docentes, con los grados a los que corresponde. */
    public function paraDocentes(): ?array
    {
        $semana = $this->filaVigente();
        if (! $semana?->visible) {
            return null;
        }

        return [
            'fecha_inicio' => $semana->fecha_inicio,
            'grados' => DB::table('semana_evaluaciones_grados as sg')->join('grados as g', 'g.id', '=', 'sg.id_grado')
                ->where('sg.id_semana', $semana->id)->orderBy('g.id')->pluck('g.nombre'),
            'bloques' => $this->bloques($semana->id),
        ];
    }

    /**
     * Guarda el horario completo; si ya hay uno vigente, lo reemplaza.
     *
     * @param  array{fecha_inicio: string, visible: bool, grados: int[], bloques: array<array{id_asignatura: int, dia_semana: string}>}  $datos
     */
    public function guardar(array $datos): void
    {
        DB::transaction(function () use ($datos) {
            // Dos administradores que guardan a la vez no deben crear dos semanas vigentes.
            DB::statement('LOCK TABLE semanas_evaluaciones IN SHARE ROW EXCLUSIVE MODE');
            $valores = ['fecha_inicio' => $datos['fecha_inicio'], 'visible' => $datos['visible']];
            $id = $this->filaVigente()?->id;
            if ($id) {
                DB::table('semanas_evaluaciones')->where('id', $id)->update($valores);
                DB::table('semana_evaluaciones_grados')->where('id_semana', $id)->delete();
                DB::table('semana_evaluaciones_bloques')->where('id_semana', $id)->delete();
            } else {
                $id = DB::table('semanas_evaluaciones')->insertGetId($valores);
            }

            DB::table('semana_evaluaciones_grados')->insert(
                array_map(fn ($grado) => ['id_semana' => $id, 'id_grado' => $grado], $datos['grados'])
            );
            // El orden de cada día es el orden en que vienen sus bloques.
            $orden = array_fill_keys(self::DIAS, 0);
            $filas = [];
            foreach ($datos['bloques'] as ['id_asignatura' => $asignatura, 'dia_semana' => $dia]) {
                $filas[] = ['id_semana' => $id, 'id_asignatura' => $asignatura, 'dia_semana' => $dia, 'orden' => ++$orden[$dia]];
            }
            DB::table('semana_evaluaciones_bloques')->insert($filas);
        });
    }

    /** Muestra u oculta el horario vigente. Devuelve false si no hay ninguno. */
    public function cambiarVisibilidad(bool $visible): bool
    {
        $id = $this->filaVigente()?->id;

        return $id && DB::table('semanas_evaluaciones')->where('id', $id)->update(['visible' => $visible]);
    }

    private function filaVigente(): ?object
    {
        return DB::table('semanas_evaluaciones')->where('fecha_inicio', '>=', self::primerLunes())->orderBy('fecha_inicio')->first();
    }

    private function bloques(int $semana)
    {
        return DB::table('semana_evaluaciones_bloques as b')
            ->join('asignaturas as a', 'a.id', '=', 'b.id_asignatura')
            ->where('b.id_semana', $semana)
            ->orderBy('b.orden')
            ->get(['b.id_asignatura', 'a.nombre as asignatura', 'b.dia_semana', 'b.orden']);
    }
}
