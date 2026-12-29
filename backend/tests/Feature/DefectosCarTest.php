<?php

namespace Tests\Feature;

use App\Support\HoraEscolar;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

/** Regresión de los defectos del informe documentacion/Informe-CAR.pdf; cada prueba lleva su código. */
class DefectosCarTest extends SeguridadTestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_d01_un_id_o_filtro_mal_formado_no_produce_un_error_500(): void
    {
        Sanctum::actingAs($this->usuario());
        foreach (['abc', '99999999999999999999', '1.5'] as $id) {
            foreach (['estudiantes', 'pagos', 'ciclos', 'expedientes', 'familias', 'reportes/libreta'] as $recurso) {
                $this->getJson("/api/{$recurso}/{$id}")->assertNotFound();
            }
            $this->getJson("/api/anuncios/{$id}/enterados")->assertNotFound();
            $this->getJson("/api/encargado/hijos/{$id}/portal")->assertNotFound();
        }
        foreach (['filtros[id]=abc', 'filtros[id]=99999999999999999999', "filtros[id]='", 'filtros[activo]=quizas', 'orden[]=id', 'direccion[]=asc'] as $consulta) {
            $this->assertSame(422, $this->getJson("/api/estudiantes?{$consulta}")->status(), $consulta);
        }
        $this->getJson('/api/expedientes?buscar[]=a')->assertUnprocessable();
        $this->getJson('/api/estudiantes?filtros[activo]=true&orden=apellidos&direccion=desc')->assertOk();
        $this->getJson('/api/matriculas?filtros[estado]=1')->assertOk();
    }

    public function test_d02_un_numero_que_no_cabe_en_la_columna_se_rechaza(): void
    {
        $grupo = $this->grupo();
        Sanctum::actingAs($this->usuario());
        $seccion = DB::table('matriculas')->where('id', $grupo['matricula'])->value('id_seccion');
        $this->putJson("/api/secciones/{$seccion}", ['capacidad' => 99999999999])->assertJsonValidationErrors('capacidad');
        $arancel = $this->arancel($grupo);
        $this->putJson("/api/aranceles-base/{$arancel}", ['monto_estandar' => 1e15])->assertJsonValidationErrors('monto_estandar');
        foreach (['abc', 99999999999] as $id) {
            $this->postJson('/api/descuentos-alumnos', [
                'id_estudiante' => $grupo['alumno'], 'id_arancel' => $id, 'porcentaje_descuento' => 10, 'motivo' => 'Beca',
            ])->assertJsonValidationErrors('id_arancel');
        }
    }

    public function test_d03_un_anuncio_programado_solo_lo_ve_el_administrador_hasta_su_hora_en_el_salvador(): void
    {
        // 17:00 en El Salvador son las 23:00 UTC.
        Carbon::setTestNow('2026-03-10 23:00:00');
        $admin = $this->usuario();
        Sanctum::actingAs($admin);
        $id = $this->postJson('/api/anuncios', [
            'titulo' => 'Programado', 'contenido' => 'x', 'destinatarios' => 'todos', 'fecha_publicacion' => '2026-03-10 18:00',
            'autor_id' => $this->usuario('Secretaría')->id,
        ])->assertCreated()->json('id');
        $this->assertSame($admin->id, DB::table('anuncios')->where('id', $id)->value('autor_id'));
        $this->getJson("/api/anuncios/{$id}")->assertOk();

        $roles = array_map(fn ($rol) => $this->usuario($rol), ['Secretaría', 'Docente', 'Estudiante', 'Encargado']);
        foreach ($roles as $usuario) {
            Sanctum::actingAs($usuario);
            $this->getJson("/api/anuncios/{$id}")->assertNotFound();
        }
        Carbon::setTestNow('2026-03-11 00:01:00');
        foreach ($roles as $usuario) {
            Sanctum::actingAs($usuario);
            $this->getJson("/api/anuncios/{$id}")->assertOk();
        }
    }

    public function test_d03_una_tarea_programada_no_se_adelanta_seis_horas(): void
    {
        Carbon::setTestNow('2026-03-10 23:00:00');
        $grupo = $this->grupo();
        $tarea = DB::table('tareas')->insertGetId([
            'id_asignacion_curso' => $grupo['asignacion'], 'titulo' => 'Programada', 'estado' => 'publicada',
            'fecha_publicacion' => '2026-03-10 18:00:00', 'fecha_entrega' => '2026-03-20 18:00:00',
        ]);
        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson("/api/tareas/{$tarea}")->assertNotFound();
        Carbon::setTestNow('2026-03-11 00:01:00');
        $this->getJson("/api/tareas/{$tarea}")->assertOk();
    }

    public function test_d04_un_pago_exige_un_monto_real_y_una_fecha_que_ya_llego(): void
    {
        Carbon::setTestNow('2026-03-11 03:00:00'); // 21:00 del día 10 en El Salvador.
        $grupo = $this->grupo();
        $cuenta = $this->cuenta($grupo, 30);
        Sanctum::actingAs($this->usuario('Secretaría'));
        $pago = ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 10];
        foreach ([0, -5, 0.001, 10.005] as $monto) {
            $this->postJson('/api/pagos', ['monto_pago' => $monto] + $pago)->assertJsonValidationErrors('monto_pago');
        }
        $this->postJson('/api/pagos', ['fecha_pago' => '2026-03-11'] + $pago)->assertJsonValidationErrors('fecha_pago');
        $this->postJson('/api/pagos', $pago)->assertCreated()->assertJsonPath('fecha_pago', '2026-03-10');
    }

    public function test_d05_el_saldo_y_el_estado_de_un_cobro_no_se_escriben_a_mano(): void
    {
        $grupo = $this->grupo();
        $cuenta = $this->cuenta($grupo, 30);
        Sanctum::actingAs($this->usuario());
        $this->putJson("/api/cuentas-por-cobrar/{$cuenta}", ['saldo_pendiente' => 0])->assertJsonValidationErrors('saldo_pendiente');
        $this->putJson("/api/cuentas-por-cobrar/{$cuenta}", ['estado' => 'pagado'])->assertJsonValidationErrors('estado');
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 10])->assertCreated();
        $this->putJson("/api/cuentas-por-cobrar/{$cuenta}", ['monto_original' => 9])->assertJsonValidationErrors('monto_original');
        $corregida = $this->putJson("/api/cuentas-por-cobrar/{$cuenta}", ['monto_original' => 25])->assertOk()->json();
        $this->assertEquals(15, DB::table('cuentas_por_cobrar')->where('id', $corregida['id'])->value('saldo_pendiente'));
    }

    public function test_d06_ninguna_ruta_matricula_sin_cupo_ni_a_un_estudiante_inactivo(): void
    {
        $grupo = $this->grupo();
        $matricula = DB::table('matriculas')->where('id', $grupo['matricula'])->first();
        Sanctum::actingAs($this->usuario());
        foreach ([0, -1] as $capacidad) {
            $this->putJson("/api/secciones/{$matricula->id_seccion}", ['capacidad' => $capacidad])->assertJsonValidationErrors('capacidad');
        }
        $this->putJson("/api/secciones/{$matricula->id_seccion}", ['capacidad' => 1])->assertOk();

        $nuevo = ['id_estudiante' => $this->estudiante(), 'id_ciclo' => $matricula->id_ciclo, 'id_seccion' => $matricula->id_seccion];
        $this->postJson('/api/matriculas', $nuevo)->assertJsonValidationErrors('id_seccion');
        $this->postJson('/api/inscripciones', $nuevo)->assertJsonValidationErrors('id_seccion');

        // Cambiar de sección o reactivar también ocupa un cupo; guardar la misma matrícula, no.
        $otra = DB::table('secciones')->insertGetId([
            'id_grado' => DB::table('secciones')->where('id', $matricula->id_seccion)->value('id_grado'),
            'id_ciclo' => $matricula->id_ciclo, 'nombre' => 'B', 'capacidad' => 5,
        ]);
        $ajena = $this->postJson('/api/matriculas', ['id_seccion' => $otra] + $nuevo)->assertCreated()->json('id');
        $this->putJson("/api/matriculas/{$ajena}", ['id_seccion' => $matricula->id_seccion])->assertJsonValidationErrors('id_seccion');
        $this->putJson("/api/matriculas/{$matricula->id}", ['estado' => true])->assertOk();
        $this->postJson('/api/matriculas', ['id_estudiante' => $this->estudiante()] + $nuevo + [])->assertJsonValidationErrors('id_seccion');
        $this->postJson('/api/matriculas', ['id_estudiante' => $this->estudiante(), 'id_seccion' => $otra] + $nuevo)->assertCreated();
        $this->putJson("/api/secciones/{$otra}", ['capacidad' => 1])->assertJsonValidationErrors('capacidad');

        $inactivo = ['id_estudiante' => $this->estudiante(false), 'id_seccion' => $otra] + $nuevo;
        $this->postJson('/api/matriculas', $inactivo)->assertJsonValidationErrors('id_estudiante');
        $this->postJson('/api/inscripciones', $inactivo)->assertJsonValidationErrors('id_estudiante');
    }

    public function test_d07_activar_un_ciclo_desactiva_los_demas(): void
    {
        $this->grupo();
        Sanctum::actingAs($this->usuario());
        $nuevo = $this->postJson('/api/ciclos', ['fecha_inicio' => '2027-01-10', 'fecha_fin' => '2027-11-30', 'activo' => true])
            ->assertCreated()->json('id');
        $this->assertSame([$nuevo], DB::table('ciclos')->where('activo', true)->pluck('id')->all());
    }

    public function test_d08_la_asistencia_solo_admite_dias_que_ya_llegaron_dentro_del_ciclo(): void
    {
        Carbon::setTestNow('2026-03-11 03:00:00');
        $grupo = $this->grupo();
        Sanctum::actingAs($grupo['docente']);
        $registro = ['asistencias' => [['id_matricula' => $grupo['matricula'], 'estado' => 'Presente']]];
        $url = "/api/asignaciones/{$grupo['asignacion']}/asistencias";
        $this->putJson("{$url}/2026-03-11", $registro)->assertJsonValidationErrors('fecha');
        $this->putJson("{$url}/2025-12-31", $registro)->assertJsonValidationErrors('fecha');
        $this->putJson("{$url}/2026-03-10", $registro)->assertOk();
        $this->postJson('/api/asistencias', [
            'id_matricula' => $grupo['matricula'], 'id_asignacion_curso' => $grupo['asignacion'], 'fecha' => '2026-04-01', 'estado' => 'Presente',
        ])->assertJsonValidationErrors('fecha');
        $this->getJson("{$url}?fecha=99999-01-01")->assertUnprocessable();
    }

    public function test_d09_un_horario_solo_admite_dias_de_clase(): void
    {
        $grupo = $this->grupo();
        Sanctum::actingAs($this->usuario());
        $bloque = ['id_asignacion_curso' => $grupo['asignacion'], 'hora_inicio' => '08:00', 'hora_fin' => '09:00'];
        $this->postJson('/api/horarios', ['dia_semana' => 'Lunar'] + $bloque)->assertJsonValidationErrors('dia_semana');
        $this->postJson('/api/horarios', ['dia_semana' => 'Miércoles'] + $bloque)->assertCreated();
    }

    public function test_d10_las_cuentas_exigen_datos_validos_y_nadie_se_bloquea_a_si_mismo(): void
    {
        $admin = $this->usuario();
        Sanctum::actingAs($admin);
        $datos = ['nombre_usuario' => 'car-'.uniqid(), 'correo' => 'car-'.uniqid().'@colegio.test', 'contrasena' => 'Clave-larga-1',
            'id_rol' => $admin->id_rol, 'activo' => true];
        $this->postJson('/api/usuarios', ['contrasena' => 'a'] + $datos)->assertJsonValidationErrors('contrasena');
        $this->postJson('/api/usuarios', ['correo' => 'no-es-correo'] + $datos)->assertJsonValidationErrors('correo');
        $this->postJson('/api/usuarios', ['correo' => mb_strtoupper($admin->correo)] + $datos)->assertJsonValidationErrors('correo');
        $this->postJson('/api/usuarios', ['nombre_usuario' => 'a@b'] + $datos)->assertJsonValidationErrors('nombre_usuario');

        $docente = $this->usuario('Docente');
        $this->putJson("/api/usuarios/{$admin->id}", ['activo' => false])->assertJsonValidationErrors('activo');
        $this->putJson("/api/usuarios/{$admin->id}", ['id_rol' => $docente->id_rol])->assertJsonValidationErrors('id_rol');
        $this->deleteJson("/api/usuarios/{$admin->id}")->assertUnprocessable();
        $this->putJson("/api/usuarios/{$docente->id}", ['activo' => false])->assertOk();
    }

    private function estudiante(bool $activo = true): int
    {
        return DB::table('estudiantes')->insertGetId([
            'codigo_nie' => substr(uniqid(), -10), 'nombres' => 'Otro', 'apellidos' => 'Alumno', 'activo' => $activo,
        ]);
    }

    private function arancel(array $grupo): int
    {
        return DB::table('aranceles_base')->insertGetId([
            'id_ciclo' => DB::table('matriculas')->where('id', $grupo['matricula'])->value('id_ciclo'),
            'nombre_concepto' => 'Arancel '.uniqid(), 'dia_vencimiento_mes' => 5, 'monto_estandar' => 30, 'tipo_cobro' => 'unico', 'fecha_vencimiento' => '2099-01-01',
        ]);
    }

    private function cuenta(array $grupo, float $monto): int
    {
        return DB::table('cuentas_por_cobrar')->insertGetId([
            'id_estudiante' => $grupo['alumno'], 'id_arancel' => $this->arancel($grupo), 'concepto' => 'Cobro', 'monto_original' => $monto,
            'monto_mora' => 0, 'saldo_pendiente' => $monto, 'fecha_emision' => HoraEscolar::hoy(), 'fecha_vencimiento' => '2099-01-01', 'estado' => 'pendiente',
        ]);
    }
}
