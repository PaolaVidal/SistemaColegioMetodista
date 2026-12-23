<?php

namespace Tests\Feature;

use App\Services\Reportes\LibretaCalificaciones;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class RecuperacionTest extends SeguridadTestCase
{
    /** Período con un estudiante reprobado (3.7) y otro aprobado (8.0), ambos con nota del examen. */
    private function periodoConReprobado(): array
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        DB::table('asignaturas')->where('id', $asignacion->id_asignatura)->update(['nombre' => 'Biblia']);
        DB::table('evaluaciones')->where('id', $grupo['evaluacion'])->update(['ponderacion' => 35, 'bloque' => 1]);
        $bloque2 = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $asignacion->id, 'nombre' => 'Lab', 'ponderacion' => 35, 'periodo' => 1, 'bloque' => 2]);
        $examen = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $asignacion->id, 'nombre' => 'Examen', 'ponderacion' => 30, 'periodo' => 1, 'bloque' => 3]);
        $aprobado = DB::table('matriculas')->insertGetId([
            'id_estudiante' => DB::table('estudiantes')->insertGetId(['codigo_nie' => 'R'.random_int(1000000, 9999999), 'nombres' => 'Ana', 'apellidos' => 'Aprobada']),
            'id_ciclo' => $asignacion->id_ciclo, 'id_seccion' => $asignacion->id_seccion,
        ]);
        foreach ([[$grupo['matricula'], 4, 4, 3], [$aprobado, 8, 8, 8]] as [$matricula, $n1, $n2, $n3]) {
            DB::table('calificaciones')->insert([
                ['id_evaluacion' => $grupo['evaluacion'], 'id_matricula' => $matricula, 'nota' => $n1],
                ['id_evaluacion' => $bloque2, 'id_matricula' => $matricula, 'nota' => $n2],
                ['id_evaluacion' => $examen, 'id_matricula' => $matricula, 'nota' => $n3],
            ]);
        }
        Sanctum::actingAs($grupo['docente']);

        return $grupo + ['aprobado' => $aprobado, 'examen' => $examen];
    }

    private function crearRecuperacion(array $grupo, int $periodo = 1)
    {
        return $this->postJson('/api/evaluaciones', [
            'id_asignacion_curso' => $grupo['asignacion'], 'nombre' => 'Recuperación', 'periodo' => $periodo, 'bloque' => 4,
        ]);
    }

    public function test_la_recuperacion_promedia_con_el_examen_y_reemplaza_su_30(): void
    {
        $grupo = $this->periodoConReprobado();
        $id = $this->crearRecuperacion($grupo)->assertCreated()->assertJsonPath('ponderacion', '30.00')->json('id');

        $this->putJson("/api/evaluaciones/{$id}/calificaciones", ['calificaciones' => [['id_matricula' => $grupo['matricula'], 'nota' => 9]]])
            ->assertOk();

        // Examen efectivo (3 + 9) / 2 = 6 → (4 × 35 + 4 × 35 + 6 × 30) / 100 = 4.6. La recuperación no suma peso.
        $libreta = app(LibretaCalificaciones::class);
        $this->assertSame(4.6, $libreta->datos($grupo['alumno'])['notas']['biblia'][1]);
        $this->assertEquals(4.6, DB::table('alertas_rendimiento')->where('id_matricula', $grupo['matricula'])->value('ultimo_promedio'));
        $this->assertEquals(6, DB::table('calificaciones_efectivas')->where('id_evaluacion', $grupo['examen'])
            ->where('id_matricula', $grupo['matricula'])->value('nota'));
    }

    public function test_solo_quien_reprobo_y_tiene_examen_puede_recuperar(): void
    {
        $grupo = $this->periodoConReprobado();
        $id = $this->crearRecuperacion($grupo)->json('id');

        $this->putJson("/api/evaluaciones/{$id}/calificaciones", ['calificaciones' => [['id_matricula' => $grupo['aprobado'], 'nota' => 9]]])
            ->assertUnprocessable()->assertJsonValidationErrors('calificaciones');
        $this->postJson('/api/calificaciones', ['id_evaluacion' => $id, 'id_matricula' => $grupo['aprobado'], 'nota' => 9])
            ->assertUnprocessable();
        $this->assertDatabaseMissing('calificaciones', ['id_evaluacion' => $id]);

        // Sin nota del examen tampoco: se promedia con ella.
        DB::table('calificaciones')->where('id_evaluacion', $grupo['examen'])->where('id_matricula', $grupo['matricula'])->delete();
        $this->putJson("/api/evaluaciones/{$id}/calificaciones", ['calificaciones' => [['id_matricula' => $grupo['matricula'], 'nota' => 9]]])
            ->assertUnprocessable();
    }

    public function test_la_recuperacion_es_unica_requiere_examen_y_solo_se_elimina_sin_notas(): void
    {
        $grupo = $this->periodoConReprobado();
        $this->crearRecuperacion($grupo, 2)->assertUnprocessable()->assertJsonValidationErrors('bloque');
        $id = $this->crearRecuperacion($grupo)->assertCreated()->json('id');
        $this->crearRecuperacion($grupo)->assertUnprocessable()->assertJsonValidationErrors('bloque');
        $this->putJson("/api/evaluaciones/{$id}", ['ponderacion' => 20])->assertUnprocessable();
        $this->putJson("/api/evaluaciones/{$id}", ['nombre' => 'Segunda oportunidad'])->assertOk();

        $this->putJson("/api/evaluaciones/{$id}/calificaciones", ['calificaciones' => [['id_matricula' => $grupo['matricula'], 'nota' => 7]]])->assertOk();
        $this->deleteJson("/api/evaluaciones/{$id}")->assertUnprocessable();

        DB::table('calificaciones')->where('id_evaluacion', $id)->delete();
        $this->deleteJson("/api/evaluaciones/{$id}")->assertNoContent();
    }
}
