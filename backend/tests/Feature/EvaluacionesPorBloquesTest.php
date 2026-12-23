<?php

namespace Tests\Feature;

use App\Services\Reportes\LibretaCalificaciones;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class EvaluacionesPorBloquesTest extends SeguridadTestCase
{
    private function preparar(): array
    {
        $grupo = $this->grupo();
        // La evaluación base del grupo se elimina para empezar el período vacío.
        DB::table('evaluaciones')->where('id', $grupo['evaluacion'])->delete();
        Sanctum::actingAs($grupo['docente']);

        return $grupo;
    }

    private function crear(array $grupo, array $datos)
    {
        return $this->postJson('/api/evaluaciones', $datos + ['id_asignacion_curso' => $grupo['asignacion'], 'periodo' => 1]);
    }

    public function test_cada_bloque_de_35_se_divide_en_las_actividades_que_se_quiera(): void
    {
        $grupo = $this->preparar();

        foreach ([10, 10, 15] as $i => $peso) {
            $this->crear($grupo, ['nombre' => "Actividad {$i}", 'ponderacion' => $peso, 'bloque' => 1])->assertCreated();
        }
        $this->crear($grupo, ['nombre' => 'De más', 'ponderacion' => 0.5, 'bloque' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('ponderacion');

        $this->crear($grupo, ['nombre' => 'Proyecto', 'ponderacion' => 20, 'bloque' => 2])->assertCreated();
        $otra = $this->crear($grupo, ['nombre' => 'Exposición', 'ponderacion' => 15, 'bloque' => 2])->assertCreated()->json('id');
        $this->putJson("/api/evaluaciones/{$otra}", ['ponderacion' => 16])->assertUnprocessable();
        // Mover una actividad al bloque lleno tampoco se permite.
        $this->putJson("/api/evaluaciones/{$otra}", ['bloque' => 1])->assertUnprocessable();
    }

    public function test_el_examen_vale_30_es_unico_y_no_se_mueve_ni_se_elimina(): void
    {
        $grupo = $this->preparar();

        $examen = $this->crear($grupo, ['nombre' => 'Examen del período', 'bloque' => 3])->assertCreated();
        $this->assertEquals(30, $examen->json('ponderacion'));
        $id = $examen->json('id');

        $this->crear($grupo, ['nombre' => 'Otro examen', 'bloque' => 3])->assertUnprocessable()->assertJsonValidationErrors('bloque');
        $this->crear($grupo, ['nombre' => 'Examen 2', 'bloque' => 3, 'periodo' => 2, 'ponderacion' => 25])
            ->assertUnprocessable()->assertJsonValidationErrors('ponderacion');

        $this->putJson("/api/evaluaciones/{$id}", ['nombre' => 'Prueba objetiva'])->assertOk()->assertJsonPath('nombre', 'Prueba objetiva');
        $this->putJson("/api/evaluaciones/{$id}", ['ponderacion' => 35])->assertUnprocessable();
        $this->putJson("/api/evaluaciones/{$id}", ['periodo' => 2])->assertUnprocessable();
        $this->putJson("/api/evaluaciones/{$id}", ['bloque' => 1])->assertUnprocessable();
        $this->deleteJson("/api/evaluaciones/{$id}")->assertUnprocessable();
        $this->assertDatabaseHas('evaluaciones', ['id' => $id, 'bloque' => 3]);

        // Una actividad no puede convertirse en el examen.
        $actividad = $this->crear($grupo, ['nombre' => 'Tarea', 'ponderacion' => 10, 'bloque' => 1, 'periodo' => 2])->json('id');
        $this->putJson("/api/evaluaciones/{$actividad}", ['bloque' => 3])->assertUnprocessable();
        $this->deleteJson("/api/evaluaciones/{$actividad}")->assertNoContent();
    }

    public function test_el_promedio_del_periodo_pondera_los_tres_bloques(): void
    {
        $grupo = $this->preparar();
        $notas = [[35, 1, 10], [35, 2, 6], [30, 3, 8]];
        foreach ($notas as [$peso, $bloque, $nota]) {
            $id = $this->crear($grupo, ['nombre' => "B{$bloque}", 'ponderacion' => $peso, 'bloque' => $bloque])->json('id');
            DB::table('calificaciones')->insert(['id_evaluacion' => $id, 'id_matricula' => $grupo['matricula'], 'nota' => $nota]);
        }
        // (10 × 35 + 6 × 35 + 8 × 30) / 100 = 8.0
        $datos = app(LibretaCalificaciones::class)->datos($grupo['alumno']);
        $this->assertSame(8.0, $datos['notas']['prueba'][1]);
    }
}
