<?php

namespace Tests\Feature;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class SemanaEvaluacionesTest extends SeguridadTestCase
{
    private const URL = '/api/semana-evaluaciones';

    protected function setUp(): void
    {
        parent::setUp();
        DB::table('semanas_evaluaciones')->delete();
        // Miércoles 7 de octubre de 2026, mediodía en El Salvador.
        Carbon::setTestNow(Carbon::parse('2026-10-07 18:00:00', 'UTC'));
    }

    private function materias(int $cantidad): array
    {
        return array_map(fn ($i) => DB::table('asignaturas')->insertGetId(['nombre' => "Materia {$i}", 'codigo' => 'SE'.$i.random_int(1000, 9999)]), range(1, $cantidad));
    }

    private function gradoDe(array $grupo): int
    {
        return DB::table('matriculas')->join('secciones', 'secciones.id', '=', 'matriculas.id_seccion')
            ->where('matriculas.id', $grupo['matricula'])->value('id_grado');
    }

    private function datos(array $grados, array $materias, array $cambios = []): array
    {
        return array_merge([
            'fecha_inicio' => '2026-10-12', 'visible' => true, 'grados' => $grados,
            'bloques' => array_map(fn ($m) => ['id_asignatura' => $m, 'dia_semana' => 'Lunes'], $materias),
        ], $cambios);
    }

    public function test_el_administrador_guarda_el_orden_y_reemplaza_el_horario_vigente(): void
    {
        $grado = $this->gradoDe($this->grupo());
        [$a, $b, $c] = $this->materias(3);
        Sanctum::actingAs($this->usuario());

        $this->getJson(self::URL)->assertOk()->assertExactJson(['semana' => null]);
        $this->putJson(self::URL, $this->datos([$grado], [$b, $a]))->assertOk()
            ->assertJsonPath('semana.bloques.0.id_asignatura', $b)
            ->assertJsonPath('semana.bloques.1.orden', 2);

        // Al volver a guardar, incluso con otra semana, sigue habiendo un solo horario.
        $this->putJson(self::URL, $this->datos([$grado], [$a], ['fecha_inicio' => '2026-10-19', 'bloques' => [
            ['id_asignatura' => $c, 'dia_semana' => 'Viernes'], ['id_asignatura' => $a, 'dia_semana' => 'Miércoles'], ['id_asignatura' => $b, 'dia_semana' => 'Viernes'],
        ]]))->assertOk()->assertJsonPath('semana.fecha_inicio', '2026-10-19');
        $this->assertDatabaseCount('semanas_evaluaciones', 1);
        $viernes = collect($this->getJson(self::URL)->json('semana.bloques'))->where('dia_semana', 'Viernes')->pluck('id_asignatura')->all();
        $this->assertSame([$c, $b], array_values($viernes));
    }

    public function test_rechaza_datos_invalidos(): void
    {
        $grado = $this->gradoDe($this->grupo());
        [$a] = $this->materias(1);
        Sanctum::actingAs($this->usuario());

        $casos = [
            'fecha_inicio' => [['fecha_inicio' => '2026-10-13'], ['fecha_inicio' => '2026-09-28'], ['fecha_inicio' => 'mañana']],
            'grados' => [['grados' => []]],
            'grados.0' => [['grados' => [999999999]]],
            'bloques' => [['bloques' => []]],
            'bloques.0.dia_semana' => [['bloques' => [['id_asignatura' => $a, 'dia_semana' => 'Sábado']]]],
            'bloques.1.id_asignatura' => [['bloques' => [['id_asignatura' => $a, 'dia_semana' => 'Lunes'], ['id_asignatura' => $a, 'dia_semana' => 'Martes']]]],
        ];
        foreach ($casos as $campo => $cambios) {
            foreach ($cambios as $cambio) {
                $this->putJson(self::URL, $this->datos([$grado], [$a], $cambio))->assertStatus(422)->assertJsonValidationErrors($campo);
            }
        }
        $this->assertDatabaseCount('semanas_evaluaciones', 0);
    }

    public function test_solo_el_administrador_lo_gestiona(): void
    {
        $grupo = $this->grupo();
        [$a] = $this->materias(1);
        foreach ([$grupo['docente'], $grupo['estudiante'], $this->usuario('Secretaría')] as $usuario) {
            Sanctum::actingAs($usuario);
            $this->getJson(self::URL)->assertForbidden();
            $this->putJson(self::URL, $this->datos([$this->gradoDe($grupo)], [$a]))->assertForbidden();
            $this->patchJson(self::URL, ['visible' => false])->assertForbidden();
        }
    }

    public function test_el_estudiante_lo_ve_solo_si_es_para_su_grado_y_esta_visible(): void
    {
        $grupo = $this->grupo();
        $otro = $this->grupo();
        [$a, $b] = $this->materias(2);
        $admin = $this->usuario();
        Sanctum::actingAs($admin);
        $this->patchJson(self::URL, ['visible' => false])->assertNotFound();
        $this->putJson(self::URL, $this->datos([$this->gradoDe($grupo)], [$b, $a]))->assertOk();

        Sanctum::actingAs($grupo['estudiante']);
        $semana = $this->getJson('/api/estudiante/portal')->assertOk()->json('semana_evaluaciones');
        $this->assertSame('2026-10-12', $semana['fecha_inicio']);
        $this->assertSame(['Materia 2', 'Materia 1'], array_column($semana['bloques'], 'asignatura'));
        Sanctum::actingAs($otro['estudiante']);
        $this->getJson('/api/estudiante/portal')->assertOk()->assertJsonPath('semana_evaluaciones', null);

        Sanctum::actingAs($admin);
        $this->patchJson(self::URL, ['visible' => false])->assertOk()->assertJsonPath('semana.visible', false);
        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson('/api/estudiante/portal')->assertJsonPath('semana_evaluaciones', null);
    }

    public function test_el_docente_lo_consulta_mientras_esta_visible(): void
    {
        $grupo = $this->grupo();
        $grado = $this->gradoDe($grupo);
        [$a, $b] = $this->materias(2);
        $admin = $this->usuario();
        $url = '/api/docente/semana-evaluaciones';
        Sanctum::actingAs($grupo['docente']);
        $this->getJson($url)->assertOk()->assertExactJson(['semana' => null]);

        Sanctum::actingAs($admin);
        $this->putJson(self::URL, $this->datos([$grado], [$b, $a]))->assertOk();
        $this->getJson($url)->assertForbidden();
        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson($url)->assertForbidden();

        Sanctum::actingAs($grupo['docente']);
        $semana = $this->getJson($url)->assertOk()->json('semana');
        $this->assertSame([DB::table('grados')->where('id', $grado)->value('nombre')], $semana['grados']);
        $this->assertSame(['Materia 2', 'Materia 1'], array_column($semana['bloques'], 'asignatura'));

        Sanctum::actingAs($admin);
        $this->patchJson(self::URL, ['visible' => false])->assertOk();
        Sanctum::actingAs($grupo['docente']);
        $this->getJson($url)->assertExactJson(['semana' => null]);
    }

    public function test_deja_de_mostrarse_al_pasar_la_semana_y_se_puede_crear_otro(): void
    {
        $grupo = $this->grupo();
        $grado = $this->gradoDe($grupo);
        [$a] = $this->materias(1);
        $admin = $this->usuario();
        Sanctum::actingAs($admin);
        $this->putJson(self::URL, $this->datos([$grado], [$a]))->assertOk();

        // Viernes 16 a las 11 p. m. en El Salvador (ya es sábado en UTC): todavía se muestra.
        Carbon::setTestNow(Carbon::parse('2026-10-17 05:00:00', 'UTC'));
        $this->assertNotNull($this->getJson(self::URL)->json('semana'));

        // Sábado 17: ya no se muestra a nadie.
        Carbon::setTestNow(Carbon::parse('2026-10-17 07:00:00', 'UTC'));
        $this->getJson(self::URL)->assertExactJson(['semana' => null]);
        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson('/api/estudiante/portal')->assertJsonPath('semana_evaluaciones', null);

        Sanctum::actingAs($admin);
        $this->putJson(self::URL, $this->datos([$grado], [$a]))->assertStatus(422)->assertJsonValidationErrors('fecha_inicio');
        $this->putJson(self::URL, $this->datos([$grado], [$a], ['fecha_inicio' => '2026-10-19']))->assertOk();
        $this->assertDatabaseCount('semanas_evaluaciones', 2);
    }
}
