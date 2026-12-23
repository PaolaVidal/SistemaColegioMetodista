<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// Cambio de docente en clases y grados. Notas, asistencias, tareas, evaluaciones y planificaciones
// pertenecen a la clase (asignaciones_cursos), así que solo se cambia quién está a cargo: no se copia ni borra nada.
class RelevoDocenteService
{
    /** Tablas con los registros de una clase y la etiqueta que se muestra al usuario. */
    private const REGISTROS = [
        'evaluaciones' => 'evaluaciones', 'calificaciones' => 'notas', 'asistencias' => 'asistencias',
        'tareas' => 'tareas', 'planificaciones' => 'planificaciones',
    ];

    /** Clases y grados a cargo del docente en el ciclo activo, con los docentes que pueden tomar cada uno. */
    public function opciones(int $docente): array
    {
        $ciclos = DB::table('ciclos')->where('activo', true)->pluck('id')->all();
        $activos = DB::table('docente')->where('activo', true)->where('id', '<>', $docente)
            ->orderBy('nombres')->orderBy('apellidos')->get(['id', 'nombres', 'apellidos']);
        $clases = DB::table('asignaciones_cursos as ac')
            ->join('secciones as s', 's.id', '=', 'ac.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->where('ac.id_docente', $docente)->whereIn('ac.id_ciclo', $ciclos)
            ->orderBy('g.id')->orderBy('s.nombre')->orderBy('a.nombre')
            ->get(['ac.id', 'a.nombre as asignatura', 'g.nombre as grado', DB::raw('trim(s.nombre) as seccion')]);
        $bloques = $this->bloques($ciclos);
        $conteos = collect(self::REGISTROS)->map(fn ($etiqueta, $tabla) => $this->registrosDe($tabla)
            ->whereIn('id_asignacion_curso', $clases->pluck('id'))
            ->selectRaw('id_asignacion_curso, count(*) as total')->groupBy('id_asignacion_curso')
            ->pluck('total', 'id_asignacion_curso'));

        return [
            'clases' => $clases->map(fn ($clase) => [
                'id' => $clase->id,
                'asignatura' => $clase->asignatura,
                'grado' => $clase->grado,
                'seccion' => $clase->seccion,
                'horario' => $bloques->where('id_asignacion_curso', $clase->id)->map(fn ($b) => $this->hora($b))->values(),
                'registros' => collect(self::REGISTROS)->map(fn ($etiqueta, $tabla) => [
                    'etiqueta' => $etiqueta, 'total' => (int) ($conteos[$tabla][$clase->id] ?? 0),
                ])->filter(fn ($x) => $x['total'] > 0)->values(),
                'docentes' => $activos->map(fn ($d) => [
                    'id' => $d->id,
                    'nombre' => "{$d->nombres} {$d->apellidos}",
                    'ocupado' => ($choque = $this->choque($bloques, $clase->id, $d->id)) ? $this->hora($choque) : null,
                ])->values(),
            ])->values(),
            'grados' => DB::table('encargados_grado as e')->join('grados as g', 'g.id', '=', 'e.id_grado')
                ->where('e.id_docente', $docente)->whereIn('e.id_ciclo', $ciclos)->orderBy('g.id')
                ->get(['e.id', 'g.nombre as grado']),
            'docentes' => $activos->map(fn ($d) => ['id' => $d->id, 'nombre' => "{$d->nombres} {$d->apellidos}"]),
        ];
    }

    /** Aplica todos los cambios o ninguno. Cada elemento: ['id' => ..., 'id_docente' => ...]. */
    public function aplicar(int $docente, array $clases, array $grados, int $usuario): void
    {
        DB::transaction(function () use ($docente, $clases, $grados, $usuario) {
            foreach ($clases as $cambio) {
                $nuevo = (int) $cambio['id_docente'];
                $actual = DB::table('asignaciones_cursos')->where('id', $cambio['id'])->lockForUpdate()->first();
                $this->exigirDe($docente, $actual);
                $this->validar($actual, $nuevo);
                DB::table('asignaciones_cursos')->where('id', $actual->id)->update(['id_docente' => $nuevo, 'updated_at' => now()]);
                $this->registrar($actual->id, $docente, $nuevo, $usuario);
            }
            foreach ($grados as $cambio) {
                $actual = DB::table('encargados_grado')->where('id', $cambio['id'])->lockForUpdate()->first();
                $this->exigirDe($docente, $actual);
                $this->exigirActivo((int) $cambio['id_docente']);
                DB::table('encargados_grado')->where('id', $actual->id)
                    ->update(['id_docente' => $cambio['id_docente'], 'updated_at' => now()]);
            }
        });
    }

    /** El docente nuevo debe estar activo y libre a las horas de la clase. */
    public function validar(object $asignacion, int $nuevo): void
    {
        $this->exigirActivo($nuevo);
        $choque = $this->choque($this->bloques([$asignacion->id_ciclo]), $asignacion->id, $nuevo);
        if ($choque) {
            throw ValidationException::withMessages([
                'id_docente' => "{$choque->docente} ya tiene {$choque->asignatura} con {$choque->grado} {$choque->seccion} el {$this->hora($choque)}.",
            ]);
        }
    }

    /** Bloquea la fila del docente: dos cambios simultáneos no pueden ocuparle la misma hora. */
    public function exigirActivo(int $docente): void
    {
        $activo = DB::table('docente')->where('id', $docente)->lockForUpdate()->value('activo');
        if (! $activo) {
            throw ValidationException::withMessages(['id_docente' => 'Solo se puede asignar un docente activo.']);
        }
    }

    /** Deja constancia del cambio de docente de una clase. */
    public function registrar(int $asignacion, int $anterior, int $nuevo, int $usuario): void
    {
        DB::table('relevos_docente')->insert([
            'id_asignacion_curso' => $asignacion,
            'id_docente_anterior' => $anterior,
            'id_docente_nuevo' => $nuevo,
            'id_usuario' => $usuario,
            'ultimos_registros' => json_encode(collect(self::REGISTROS)->map(fn ($etiqueta, $tabla) => (int) $this->registrosDe($tabla)
                ->where('id_asignacion_curso', $asignacion)->max("{$tabla}.id"))),
            'created_at' => now(),
        ]);
    }

    /** Cantidad de registros de la clase por tipo, p. ej. ['evaluaciones' => 3]. Vacío si no tiene. */
    public function registros(int $asignacion): array
    {
        return collect(self::REGISTROS)
            ->mapWithKeys(fn ($etiqueta, $tabla) => [$etiqueta => $this->registrosDe($tabla)->where('id_asignacion_curso', $asignacion)->count()])
            ->filter()->all();
    }

    /** Indica si el registro lo hizo un docente que ya no está a cargo de la clase. */
    public function esHeredado(string $tabla, int $id): bool
    {
        if (! isset(self::REGISTROS[$tabla])) {
            return false;
        }
        $clase = $this->registrosDe($tabla)->where("{$tabla}.id", $id)->value('id_asignacion_curso');
        $ultimos = DB::table('relevos_docente')->where('id_asignacion_curso', $clase)->orderByDesc('id')->value('ultimos_registros');

        return $ultimos !== null && $id <= (int) (json_decode($ultimos, true)[$tabla] ?? 0);
    }

    private function registrosDe(string $tabla): Builder
    {
        $consulta = DB::table($tabla);

        return $tabla === 'calificaciones'
            ? $consulta->join('evaluaciones', 'evaluaciones.id', '=', 'calificaciones.id_evaluacion')
            : $consulta;
    }

    private function exigirDe(int $docente, ?object $registro): void
    {
        if (! $registro || (int) $registro->id_docente !== $docente) {
            throw ValidationException::withMessages(['clases' => 'Las asignaciones del docente cambiaron. Cierre esta ventana y vuelva a abrirla.']);
        }
    }

    private function bloques(array $ciclos): Collection
    {
        return DB::table('horarios as h')
            ->join('asignaciones_cursos as ac', 'ac.id', '=', 'h.id_asignacion_curso')
            ->join('docente as d', 'd.id', '=', 'ac.id_docente')
            ->join('asignaturas as a', 'a.id', '=', 'ac.id_asignatura')
            ->join('secciones as s', 's.id', '=', 'ac.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->whereIn('ac.id_ciclo', $ciclos)
            ->orderByRaw("array_position(array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'], lower(h.dia_semana))")
            ->orderBy('h.hora_inicio')
            ->get(['h.id_asignacion_curso', 'ac.id_ciclo', 'ac.id_docente', 'h.dia_semana', 'h.hora_inicio', 'h.hora_fin',
                'a.nombre as asignatura', 'g.nombre as grado', DB::raw('trim(s.nombre) as seccion'),
                DB::raw("d.nombres || ' ' || d.apellidos as docente")]);
    }

    /** Primera clase del docente que se cruza con el horario de la clase indicada. */
    private function choque(Collection $bloques, int $clase, int $docente): ?object
    {
        $propios = $bloques->where('id_asignacion_curso', $clase);

        return $bloques->first(fn ($b) => (int) $b->id_docente === $docente && (int) $b->id_asignacion_curso !== $clase
            && $propios->contains(fn ($p) => $p->id_ciclo === $b->id_ciclo && $p->dia_semana === $b->dia_semana
                && $p->hora_inicio < $b->hora_fin && $b->hora_inicio < $p->hora_fin));
    }

    private function hora(object $bloque): string
    {
        return mb_strtolower($bloque->dia_semana).' '.substr($bloque->hora_inicio, 0, 5).'–'.substr($bloque->hora_fin, 0, 5);
    }
}
