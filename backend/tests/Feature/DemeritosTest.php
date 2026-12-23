<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class DemeritosTest extends SeguridadTestCase
{
    /** Un estudiante que no está en ninguna sección del docente. */
    private function ajeno(): int
    {
        return DB::table('estudiantes')->insertGetId(['codigo_nie' => 'AJ'.random_int(10000000, 99999999), 'nombres' => 'Otro', 'apellidos' => 'Ajeno']);
    }

    public function test_el_docente_registra_demeritos_solo_a_sus_estudiantes(): void
    {
        $grupo = $this->grupo();
        $ajeno = $this->ajeno();
        Sanctum::actingAs($grupo['docente']);

        $ids = array_column($this->getJson('/api/demeritos/estudiantes')->assertOk()->json(), 'id');
        $this->assertSame([$grupo['alumno']], $ids);

        // Aunque intente atribuirlo a otro usuario, queda registrado a su nombre.
        $this->postJson('/api/demeritos', ['id_estudiante' => $grupo['alumno'], 'motivo' => 'Llegada tardía', 'registrado_por' => 1])
            ->assertCreated()->assertJsonPath('registrado_por', $grupo['docente']->id);
        $this->postJson('/api/demeritos', ['id_estudiante' => $ajeno, 'motivo' => 'Llegada tardía'])->assertForbidden();
        $this->postJson('/api/demeritos', ['id_estudiante' => $grupo['alumno'], 'motivo' => '   '])->assertStatus(422);
    }

    public function test_el_docente_solo_ve_deméritos_de_sus_estudiantes_y_edita_los_propios(): void
    {
        $grupo = $this->grupo();
        $admin = $this->usuario();
        $ajeno = $this->ajeno();
        $deAdmin = DB::table('demeritos')->insertGetId(['id_estudiante' => $grupo['alumno'], 'registrado_por' => $admin->id, 'motivo' => 'Uniforme']);
        $deAjeno = DB::table('demeritos')->insertGetId(['id_estudiante' => $ajeno, 'registrado_por' => $admin->id, 'motivo' => 'Celular']);
        $propio = DB::table('demeritos')->insertGetId(['id_estudiante' => $grupo['alumno'], 'registrado_por' => $grupo['docente']->id, 'motivo' => 'Tarde']);
        Sanctum::actingAs($grupo['docente']);

        $filas = collect($this->getJson('/api/demeritos')->assertOk()->json('data'))->keyBy('id');
        $this->assertEqualsCanonicalizing([$deAdmin, $propio], $filas->keys()->all());
        $this->assertTrue($filas[$propio]['puede_editar']);
        $this->assertFalse($filas[$deAdmin]['puede_editar']);
        $this->assertSame('Prueba', $filas[$propio]['apellidos']);
        $this->assertSame('A', $filas[$propio]['seccion']);

        $this->putJson("/api/demeritos/{$propio}", ['motivo' => 'Llegó tarde', 'estado' => false])->assertOk();
        $this->putJson("/api/demeritos/{$deAdmin}", ['estado' => false])->assertForbidden();
        $this->deleteJson("/api/demeritos/{$deAdmin}")->assertForbidden();
        $this->deleteJson("/api/demeritos/{$deAjeno}")->assertNotFound();
        $this->deleteJson("/api/demeritos/{$propio}")->assertNoContent();
        $this->assertDatabaseHas('demeritos', ['id' => $deAdmin, 'estado' => true]);
    }

    public function test_el_administrador_gestiona_deméritos_de_todos_los_estudiantes(): void
    {
        $grupo = $this->grupo();
        $ajeno = $this->ajeno();
        $admin = $this->usuario();
        $deDocente = DB::table('demeritos')->insertGetId(['id_estudiante' => $grupo['alumno'], 'registrado_por' => $grupo['docente']->id, 'motivo' => 'Tarde']);
        Sanctum::actingAs($admin);

        $ids = array_column($this->getJson('/api/demeritos/estudiantes')->assertOk()->json(), 'id');
        $this->assertContains($ajeno, $ids);
        $this->assertContains($grupo['alumno'], $ids);

        $this->postJson('/api/demeritos', ['id_estudiante' => $ajeno, 'motivo' => 'Uso del celular'])
            ->assertCreated()->assertJsonPath('registrado_por', $admin->id);
        $fila = collect($this->getJson('/api/demeritos')->json('data'))->firstWhere('id', $deDocente);
        $this->assertSame('Docente Prueba', $fila['registrado_por_nombre']);
        $this->assertTrue($fila['puede_editar']);
        $this->putJson("/api/demeritos/{$deDocente}", ['estado' => false])->assertOk();
    }

    public function test_secretaria_solo_consulta_y_familias_no_registran(): void
    {
        $grupo = $this->grupo();
        Sanctum::actingAs($this->usuario('Secretaría'));
        $this->getJson('/api/demeritos')->assertOk();
        $this->postJson('/api/demeritos', ['id_estudiante' => $grupo['alumno'], 'motivo' => 'X'])->assertForbidden();

        Sanctum::actingAs($grupo['estudiante']);
        $this->postJson('/api/demeritos', ['id_estudiante' => $grupo['alumno'], 'motivo' => 'X'])->assertForbidden();
    }

    public function test_el_portal_del_estudiante_muestra_el_historial_con_anulados(): void
    {
        $grupo = $this->grupo();
        $admin = $this->usuario();
        DB::table('demeritos')->insert([
            ['id_estudiante' => $grupo['alumno'], 'registrado_por' => $grupo['docente']->id, 'motivo' => 'Uso del celular', 'estado' => true],
            ['id_estudiante' => $grupo['alumno'], 'registrado_por' => $admin->id, 'motivo' => 'Registrado por error', 'estado' => false],
        ]);
        Sanctum::actingAs($grupo['estudiante']);

        $demeritos = collect($this->getJson('/api/estudiante/portal')->assertOk()->json('demeritos'))->keyBy('motivo');
        $this->assertCount(2, $demeritos);
        $this->assertTrue($demeritos['Uso del celular']['estado']);
        $this->assertSame('Docente Prueba', $demeritos['Uso del celular']['registrado_por']);
        $this->assertFalse($demeritos['Registrado por error']['estado']);
        // De un usuario que no es docente solo se muestra su rol, no su cuenta.
        $this->assertSame('Administrador', $demeritos['Registrado por error']['registrado_por']);
    }
}
