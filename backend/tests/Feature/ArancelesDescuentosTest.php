<?php

namespace Tests\Feature;

use App\Models\Usuario;
use App\Services\CuentasCobroService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ArancelesDescuentosTest extends TestCase
{
    use DatabaseTransactions;

    private int $ciclo;

    private int $seccion;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-03-05 10:00:00', 'America/El_Salvador'));
        $rol = DB::table('roles')->where('nombre', 'Administrador')->value('id') ?? DB::table('roles')->insertGetId(['nombre' => 'Administrador']);
        Sanctum::actingAs(Usuario::create([
            'id_rol' => $rol, 'nombre_usuario' => 'admin-aranceles', 'correo' => 'admin-aranceles@colegiometodista.test',
            'contrasena' => Hash::make('password123'), 'activo' => true,
        ]));
        $this->ciclo = DB::table('ciclos')->insertGetId(['fecha_inicio' => '2026-01-15', 'fecha_fin' => '2026-11-30', 'activo' => false]);
        $grado = DB::table('grados')->insertGetId(['nombre' => 'Grado prueba aranceles']);
        $this->seccion = DB::table('secciones')->insertGetId(['id_grado' => $grado, 'id_ciclo' => $this->ciclo, 'nombre' => 'Z', 'capacidad' => 30]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_las_cuentas_pasan_a_vencido_al_consultarlas_sin_enviar_avisos(): void
    {
        $arancel = $this->arancel('Mensualidad', 100, 'mensual');
        DB::table('aranceles_base')->where('id', $arancel)->update(['recargo_mora' => 10]);
        $estudiante = $this->estudiante('ARA0000009');
        $cuenta = fn (string $vence, float $saldo) => DB::table('cuentas_por_cobrar')->insertGetId([
            'id_estudiante' => $estudiante, 'id_arancel' => $arancel, 'concepto' => "Cuota {$vence}", 'monto_original' => 100, 'monto_mora' => 0,
            'saldo_pendiente' => $saldo, 'fecha_emision' => '2026-01-15', 'fecha_vencimiento' => $vence, 'estado' => 'pendiente',
        ]);
        [$ayer, $hoy] = [$cuenta('2026-03-04', 40), $cuenta('2026-03-05', 100)];
        $avisos = DB::table('notificaciones')->count();

        // Dos consultas: el recargo se suma una sola vez y respeta el saldo que ya tenía.
        $this->getJson('/api/cuentas-por-cobrar')->assertOk();
        $this->getJson("/api/cuentas-por-cobrar/{$ayer}")->assertOk()->assertJsonPath('estado', 'vencido');
        $vencida = DB::table('cuentas_por_cobrar')->where('id', $ayer)->first();
        $this->assertEquals([10, 50], [$vencida->monto_mora, $vencida->saldo_pendiente]);
        $this->getJson("/api/cuentas-por-cobrar/{$hoy}")->assertOk()->assertJsonPath('estado', 'pendiente');
        $this->assertSame($avisos, DB::table('notificaciones')->count());
    }

    public function test_matricula_genera_cuotas_con_descuento_y_el_descuento_afecta_las_pendientes(): void
    {
        $mensualidad = $this->arancel('Mensualidad', 100, 'mensual');
        $matricula = $this->arancel('Matrícula', 150, 'unico');
        $estudiante = $this->estudiante('ARA0000001');

        $respuesta = $this->postJson('/api/inscripciones', [
            'id_estudiante' => $estudiante, 'id_ciclo' => $this->ciclo, 'id_seccion' => $this->seccion,
            'aranceles' => [
                ['id' => $mensualidad, 'descuento' => ['porcentaje_descuento' => 25, 'motivo' => 'Beca académica']],
                ['id' => $matricula],
            ],
        ])->assertCreated();

        // Marzo a noviembre: 9 mensualidades con 25 % de descuento + 1 matrícula sin descuento.
        $cuentas = collect($respuesta->json('cuentas'));
        $this->assertCount(10, $cuentas);
        $this->assertSame(9, $cuentas->where('id_arancel', $mensualidad)->count());
        $this->assertEquals(75, $cuentas->firstWhere('id_arancel', $mensualidad)['monto_original']);
        $this->assertEquals(150, $cuentas->firstWhere('id_arancel', $matricula)['monto_original']);
        $this->assertSame('Mensualidad de marzo 2026', $cuentas->firstWhere('id_arancel', $mensualidad)['concepto']);

        // Cambiar el descuento a un monto fijo ajusta las cuotas pendientes.
        $descuento = DB::table('descuentos_alumnos')->where('id_estudiante', $estudiante)->value('id');
        $this->patchJson("/api/descuentos-alumnos/{$descuento}", ['monto_fijo_ajustado' => 50])
            ->assertOk()->assertJsonPath('porcentaje_descuento', '50.00');
        $this->assertEquals(50, DB::table('cuentas_por_cobrar')->where('id_arancel', $mensualidad)->max('saldo_pendiente'));

        // Al eliminarlo vuelven al monto estándar.
        $this->deleteJson("/api/descuentos-alumnos/{$descuento}")->assertNoContent();
        $this->assertEquals(100, DB::table('cuentas_por_cobrar')->where('id_arancel', $mensualidad)->min('saldo_pendiente'));

        // No se puede matricular dos veces en el mismo ciclo.
        $this->postJson('/api/inscripciones', [
            'id_estudiante' => $estudiante, 'id_ciclo' => $this->ciclo, 'id_seccion' => $this->seccion,
        ])->assertUnprocessable()->assertJsonValidationErrors('id_ciclo');
    }

    public function test_comprobante_automatico_correlativo_y_mora(): void
    {
        $arancel = $this->arancel('Materiales', 40, 'unico', 5);
        $estudiante = $this->estudiante('ARA0000002');
        $cuentas = app(CuentasCobroService::class)->generar($estudiante, DB::table('aranceles_base')->find($arancel));

        $primero = $this->postJson('/api/pagos', [
            'id_cuenta_cobrar' => $cuentas[0], 'concepto' => 'Abono', 'monto_pago' => 10, 'numero_comprobante' => 'MANUAL-1',
        ])->assertCreated();
        $segundo = $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuentas[0], 'concepto' => 'Abono', 'monto_pago' => 10])->assertCreated();

        $this->assertMatchesRegularExpression('/^REC-20260305-\d{4}$/', $primero->json('numero_comprobante'));
        $this->assertSame(
            (int) substr($primero->json('numero_comprobante'), -4) + 1,
            (int) substr($segundo->json('numero_comprobante'), -4),
        );

        // Al vencer se suma una sola vez el recargo por mora del arancel.
        DB::table('cuentas_por_cobrar')->where('id', $cuentas[0])->update(['fecha_vencimiento' => '2026-03-01']);
        app(CuentasCobroService::class)->aplicarMora($cuentas[0]);
        app(CuentasCobroService::class)->aplicarMora($cuentas[0]);
        $cuenta = DB::table('cuentas_por_cobrar')->find($cuentas[0]);
        $this->assertEquals(5, $cuenta->monto_mora);
        $this->assertEquals(25, $cuenta->saldo_pendiente);
    }

    public function test_aranceles_base_protegidos_y_arancel_con_pagos_no_se_elimina(): void
    {
        $base = $this->arancel('Mensualidad', 85, 'mensual');
        DB::table('aranceles_base')->where('id', $base)->update(['protegido' => true]);
        $this->deleteJson("/api/aranceles-base/{$base}")->assertUnprocessable();
        $this->patchJson("/api/aranceles-base/{$base}", ['protegido' => false])->assertUnprocessable();

        $extra = $this->arancel('Uniforme', 30, 'unico');
        $estudiante = $this->estudiante('ARA0000003');
        $cuenta = app(CuentasCobroService::class)->generar($estudiante, DB::table('aranceles_base')->find($extra))[0];
        $this->postJson('/api/descuentos-alumnos', [
            'id_estudiante' => $estudiante, 'id_arancel' => $extra, 'porcentaje_descuento' => 10, 'motivo' => 'Beca',
        ])->assertCreated();
        $pago = $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 5])
            ->assertCreated()->json('id');

        // Con pagos no se elimina nada, ni siquiera con la confirmación que se aceptaba antes.
        foreach (['', '?confirmar_pagos=1'] as $parametros) {
            $this->deleteJson("/api/aranceles-base/{$extra}{$parametros}")->assertStatus(409)->assertJsonPath('pagos', 1);
        }
        $this->assertDatabaseHas('aranceles_base', ['id' => $extra]);
        $this->assertDatabaseHas('pagos', ['id' => $pago]);

        // Al eliminar el pago erróneo la cuota recupera su saldo y el arancel ya se puede eliminar.
        $this->deleteJson("/api/pagos/{$pago}")->assertNoContent();
        $this->assertEquals(27, DB::table('cuentas_por_cobrar')->where('id', $cuenta)->value('saldo_pendiente'));
        $this->deleteJson("/api/aranceles-base/{$extra}")->assertNoContent();
        $this->assertDatabaseMissing('aranceles_base', ['id' => $extra]);
        $this->assertDatabaseMissing('cuentas_por_cobrar', ['id' => $cuenta]);
    }

    public function test_los_pagos_eliminados_quedan_en_el_historial_y_no_liberan_su_comprobante(): void
    {
        $arancel = $this->arancel('Uniforme', 30, 'unico');
        $cuenta = app(CuentasCobroService::class)->generar($this->estudiante('ARA0000011'), DB::table('aranceles_base')->find($arancel))[0];
        $pagar = fn () => $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 5])
            ->assertCreated()->json();
        $primero = $pagar();

        // Un motivo demasiado largo no elimina el pago ni deja historial.
        $this->deleteJson("/api/pagos/{$primero['id']}", ['motivo' => str_repeat('a', 256)])->assertUnprocessable();
        $this->assertDatabaseHas('pagos', ['id' => $primero['id']]);
        $this->assertDatabaseMissing('pagos_eliminados', ['codigo_nie' => 'ARA0000011']);

        $this->deleteJson("/api/pagos/{$primero['id']}", ['motivo' => 'Estudiante equivocado'])->assertNoContent();
        $copia = ['numero_comprobante' => $primero['numero_comprobante'], 'codigo_nie' => 'ARA0000011', 'monto_pago' => 5,
            'registrado_por' => 'admin-aranceles', 'eliminado_por' => 'admin-aranceles', 'motivo' => 'Estudiante equivocado'];
        $this->assertDatabaseHas('pagos_eliminados', $copia);

        // El siguiente pago del día no reutiliza el comprobante eliminado.
        $this->assertGreaterThan($primero['numero_comprobante'], $pagar()['numero_comprobante']);

        // Secretaría lo consulta, el docente no, y nadie puede modificarlo.
        foreach (['Secretaría' => 200, 'Docente' => 403] as $rol => $estado) {
            $id = DB::table('roles')->where('nombre', $rol)->value('id') ?? DB::table('roles')->insertGetId(['nombre' => $rol]);
            Sanctum::actingAs(Usuario::create([
                'id_rol' => $id, 'nombre_usuario' => "historial-{$estado}", 'correo' => "historial-{$estado}@colegiometodista.test",
                'contrasena' => Hash::make('password123'), 'activo' => true,
            ]));
            $this->getJson('/api/pagos-eliminados')->assertStatus($estado);
        }
        $this->deleteJson('/api/pagos-eliminados/1')->assertNotFound();
        $this->assertDatabaseHas('pagos_eliminados', $copia);
    }

    public function test_no_se_guarda_un_arancel_repetido_en_el_mismo_ciclo(): void
    {
        $matricula = $this->arancel('Matrícula', 40, 'unico');
        $datos = fn (string $concepto, ?int $ciclo = null) => [
            'id_ciclo' => $ciclo ?? $this->ciclo, 'nombre_concepto' => $concepto, 'monto_estandar' => 25,
            'dia_vencimiento_mes' => 10, 'fecha_vencimiento' => '2026-06-20', 'recargo_mora' => 0, 'tipo_cobro' => 'unico',
        ];
        foreach (['Matrícula', 'MATRICULA', '  matrícula '] as $repetido) {
            $this->postJson('/api/aranceles-base', $datos($repetido))->assertUnprocessable()->assertJsonValidationErrors('nombre_concepto');
        }
        $uniforme = $this->postJson('/api/aranceles-base', $datos('Uniforme'))->assertCreated()->json('id');

        // Al editar tampoco se puede tomar el nombre de otro, pero sí conservar el propio.
        $this->putJson("/api/aranceles-base/{$uniforme}", $datos('matricula'))->assertUnprocessable()->assertJsonValidationErrors('nombre_concepto');
        $this->putJson("/api/aranceles-base/{$matricula}", ['nombre_concepto' => 'Matrícula', 'monto_estandar' => 45])->assertOk();

        // El mismo concepto sí puede existir en otro ciclo.
        $otro = DB::table('ciclos')->insertGetId(['fecha_inicio' => '2031-01-15', 'fecha_fin' => '2031-11-30', 'activo' => false]);
        $this->postJson('/api/aranceles-base', $datos('Uniforme', $otro))->assertCreated();
    }

    public function test_arancel_unico_vence_en_su_fecha_limite_y_da_plazo_a_quien_se_matricula_tarde(): void
    {
        $datos = ['id_ciclo' => $this->ciclo, 'nombre_concepto' => 'Excursión', 'monto_estandar' => 35,
            'dia_vencimiento_mes' => 10, 'recargo_mora' => 5, 'tipo_cobro' => 'unico'];
        $this->postJson('/api/aranceles-base', $datos)->assertUnprocessable()->assertJsonValidationErrors('fecha_vencimiento');
        $id = $this->postJson('/api/aranceles-base', $datos + ['fecha_vencimiento' => '2026-06-20'])
            ->assertCreated()->assertJsonPath('dias_plazo', 15)->json('id');
        $vence = fn (string $nie) => DB::table('cuentas_por_cobrar')->where('id', app(CuentasCobroService::class)
            ->generar($this->estudiante($nie), DB::table('aranceles_base')->find($id))[0])->value('fecha_vencimiento');

        $this->assertSame('2026-06-20', $vence('ARA0000021'));
        Carbon::setTestNow(Carbon::parse('2026-07-01 10:00:00', 'America/El_Salvador'));
        $this->assertSame('2026-07-16', $vence('ARA0000022'));
        $this->patchJson("/api/aranceles-base/{$id}", ['dias_plazo' => 30])->assertOk();
        $this->assertSame('2026-07-31', $vence('ARA0000023'));

        // Cambiar la fecha límite solo mueve los cobros sin pagar si se pide.
        $fechas = fn () => DB::table('cuentas_por_cobrar')->where('id_arancel', $id)->distinct()->pluck('fecha_vencimiento')->all();
        $this->patchJson("/api/aranceles-base/{$id}", ['fecha_vencimiento' => '2026-08-15'])->assertOk();
        $this->assertCount(3, $fechas());
        $this->patchJson("/api/aranceles-base/{$id}", ['fecha_vencimiento' => '2026-08-20', 'reagendar_cobros' => true])->assertOk();
        $this->assertSame(['2026-08-20'], $fechas());

        $this->patchJson("/api/aranceles-base/{$id}", ['tipo_cobro' => 'mensual'])->assertOk()->assertJsonPath('fecha_vencimiento', null);
    }

    public function test_reagendar_quita_la_mora_y_la_vuelve_a_sumar_si_no_se_paga(): void
    {
        $arancel = $this->arancel('Materiales', 40, 'unico', 5);
        $cuenta = app(CuentasCobroService::class)->generar($this->estudiante('ARA0000031'), DB::table('aranceles_base')->find($arancel))[0];
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 10])->assertCreated();
        $ver = fn () => $this->getJson("/api/cuentas-por-cobrar/{$cuenta}")->assertOk()->json();

        // Aún no vence: los días se suman a su fecha.
        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => 5])->assertOk()->assertJsonPath('fecha_vencimiento', '2026-06-25');

        Carbon::setTestNow(Carbon::parse('2026-07-01 10:00:00', 'America/El_Salvador'));
        $this->assertEquals(['vencido', 5, 35], [$ver()['estado'], $ver()['monto_mora'], $ver()['saldo_pendiente']]);
        foreach ([0, 366, 'x', null] as $dias) {
            $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => $dias])->assertUnprocessable();
        }
        $this->entrarComo('Secretaría');
        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => 15])->assertOk()
            ->assertJsonPath('fecha_vencimiento', '2026-07-16')->assertJsonPath('estado', 'pendiente');
        $this->assertEquals([0, 30], [$ver()['monto_mora'], $ver()['saldo_pendiente']]);

        Carbon::setTestNow(Carbon::parse('2026-07-17 10:00:00', 'America/El_Salvador'));
        $this->assertEquals(['vencido', 5, 35], [$ver()['estado'], $ver()['monto_mora'], $ver()['saldo_pendiente']]);

        // Si solo falta el recargo, reagendar lo perdonaría: no se permite. Pagado tampoco.
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 30])->assertCreated();
        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => 15])->assertUnprocessable();
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 5])->assertCreated();
        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => 15])->assertUnprocessable();
    }

    public function test_desactivar_cancela_los_cobros_sin_eliminarlos_y_secretaria_no_elimina(): void
    {
        $arancel = $this->arancel('Excursión', 40, 'unico', 5);
        [$sinPagar, $conAbono, $pagada] = array_map(fn ($nie) => app(CuentasCobroService::class)
            ->generar($this->estudiante($nie), DB::table('aranceles_base')->find($arancel))[0], ['ARA0000041', 'ARA0000042', 'ARA0000043']);
        foreach ([$conAbono => 15, $pagada => 40] as $cuenta => $monto) {
            $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Pago', 'monto_pago' => $monto])->assertCreated();
        }
        $base = $this->arancel('Mensualidad', 85, 'mensual');
        DB::table('aranceles_base')->where('id', $base)->update(['protegido' => true]);
        $estados = fn () => DB::table('cuentas_por_cobrar')->whereIn('id', [$sinPagar, $conAbono, $pagada])->orderBy('id')
            ->get()->map(fn ($c) => [$c->estado, (float) $c->saldo_pendiente])->all();

        $this->entrarComo('Secretaría');
        $this->deleteJson("/api/aranceles-base/{$arancel}")->assertForbidden();
        $this->patchJson("/api/aranceles-base/{$base}/estado", ['activo' => false])->assertUnprocessable();
        $this->patchJson("/api/aranceles-base/{$arancel}", ['activo' => false])->assertUnprocessable();
        $this->patchJson("/api/aranceles-base/{$arancel}/estado", ['activo' => false])->assertOk()->assertJsonPath('cobros', 2);

        $this->assertSame([['cancelado', 0.0], ['cancelado', 0.0], ['pagado', 0.0]], $estados());
        $this->assertSame(2, DB::table('pagos')->whereIn('id_cuenta_cobrar', [$conAbono, $pagada])->count());
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $sinPagar, 'concepto' => 'Pago', 'monto_pago' => 5])->assertUnprocessable();
        $this->postJson("/api/cuentas-por-cobrar/{$sinPagar}/reagendar", ['dias' => 15])->assertUnprocessable();

        // Vencer no revive un cobro cancelado ni genera avisos; eliminar un abono tampoco.
        Carbon::setTestNow(Carbon::parse('2026-07-01 10:00:00', 'America/El_Salvador'));
        $this->getJson('/api/cuentas-por-cobrar')->assertOk();
        $this->artisan('mora:revisar');
        $this->assertSame([['cancelado', 0.0], ['cancelado', 0.0], ['pagado', 0.0]], $estados());

        // No se cobra en matrículas nuevas mientras está desactivado.
        $this->postJson('/api/inscripciones', [
            'id_estudiante' => $this->estudiante('ARA0000044'), 'id_ciclo' => $this->ciclo, 'id_seccion' => $this->seccion,
            'aranceles' => [['id' => $arancel]],
        ])->assertUnprocessable()->assertJsonValidationErrors('aranceles');

        // Al activarlo vuelven con su saldo; como ya vencieron, llevan el recargo una vez.
        $this->patchJson("/api/aranceles-base/{$arancel}/estado", ['activo' => true])->assertOk()->assertJsonPath('cobros', 2);
        $this->assertSame([['vencido', 45.0], ['vencido', 30.0], ['pagado', 0.0]], $estados());
    }

    public function test_asignar_arancel_a_ya_matriculados_por_todos_grado_seccion_o_individual(): void
    {
        $grado = DB::table('secciones')->where('id', $this->seccion)->value('id_grado');
        $otroGrado = DB::table('grados')->insertGetId(['nombre' => 'Grado asignar']);
        $seccion = fn (int $g, string $n) => DB::table('secciones')->insertGetId(['id_grado' => $g, 'id_ciclo' => $this->ciclo, 'nombre' => $n, 'capacidad' => 30]);
        [$secB, $secC] = [$seccion($grado, 'Y'), $seccion($otroGrado, 'Z')];
        $ids = [];
        foreach ([$this->seccion, $secB, $secC, $secC] as $i => $sec) {
            $ids[$i] = $this->estudiante('ARA000005'.$i);
            DB::table('matriculas')->insert(['id_estudiante' => $ids[$i], 'id_ciclo' => $this->ciclo, 'id_seccion' => $sec, 'estado' => $i !== 3]);
        }
        $arancel = $this->arancel('Excursión', 40, 'unico', 5);
        DB::table('descuentos_alumnos')->insert(['id_estudiante' => $ids[1], 'id_arancel' => $arancel,
            'porcentaje_descuento' => 50, 'monto_fijo_ajustado' => 20, 'motivo' => 'Beca']);
        $url = "/api/aranceles-base/{$arancel}/asignar";
        $con = fn () => DB::table('cuentas_por_cobrar')->where('id_arancel', $arancel)->orderBy('id_estudiante')->pluck('id_estudiante')->all();
        $this->entrarComo('Secretaría');

        $this->postJson($url, ['alcance' => 'grados'])->assertUnprocessable();
        $this->postJson($url, ['alcance' => 'estudiantes', 'ids' => [$ids[3]]])->assertUnprocessable(); // Matrícula anulada
        $this->postJson($url, ['alcance' => 'todos', 'simular' => true])->assertOk()
            ->assertJson(['estudiantes' => 3, 'cobros' => 3, 'total' => 100, 'primer_vencimiento' => '2026-06-20']);
        $this->assertSame([], $con());

        $this->postJson($url, ['alcance' => 'secciones', 'ids' => [$secB]])->assertOk()->assertJson(['cobros' => 1, 'total' => 20]);
        $this->assertSame([$ids[1]], $con());
        // Cambiar el nombre no hace que se cobre otra vez.
        DB::table('aranceles_base')->where('id', $arancel)->update(['nombre_concepto' => 'Paseo']);
        $this->postJson($url, ['alcance' => 'grados', 'ids' => [$grado]])->assertOk()->assertJson(['cobros' => 1, 'ya_asignados' => 1]);
        $this->postJson($url, ['alcance' => 'estudiantes', 'ids' => [$ids[2]]])->assertOk()->assertJson(['cobros' => 1]);
        $this->postJson($url, ['alcance' => 'todos'])->assertOk()->assertJson(['cobros' => 0, 'ya_asignados' => 3]);
        $this->assertSame([$ids[0], $ids[1], $ids[2]], $con());

        // Mensual: desde el mes elegido; lo que ya venció recibe el plazo del arancel y no nace en mora.
        $mensual = $this->arancel('Transporte', 25, 'mensual', 5);
        $url = "/api/aranceles-base/{$mensual}/asignar";
        $uno = ['alcance' => 'estudiantes', 'ids' => [$ids[0]]];
        $this->postJson($url, $uno + ['desde' => '2030-01'])->assertUnprocessable()->assertJsonValidationErrors('desde');
        $hoy = Carbon::today('America/El_Salvador');
        $anterior = $hoy->copy()->startOfMonth()->subMonth()->format('Y-m');
        $actuales = $this->postJson($url, $uno)->assertOk()->json('cobros');
        $this->postJson($url, $uno + ['desde' => $anterior])->assertOk()
            ->assertJson(['cobros' => 1, 'primer_vencimiento' => $hoy->copy()->addDays(15)->toDateString()]);
        $this->assertSame($actuales + 1, DB::table('cuentas_por_cobrar')->where('id_arancel', $mensual)->where('estado', 'pendiente')->count());

        $this->patchJson("/api/aranceles-base/{$arancel}/estado", ['activo' => false])->assertOk();
        $this->postJson("/api/aranceles-base/{$arancel}/asignar", ['alcance' => 'todos'])->assertUnprocessable();
        $this->entrarComo('Docente', 'aranceles-docente');
        $this->postJson($url, ['alcance' => 'todos'])->assertForbidden();
    }

    public function test_quitar_a_un_estudiante_un_cobro_asignado_por_error(): void
    {
        $arancel = $this->arancel('Transporte', 25, 'mensual');
        $servicio = app(CuentasCobroService::class);
        $generar = fn (string $nie) => $servicio->generar($this->estudiante($nie), DB::table('aranceles_base')->find($arancel));
        [$uno, $otro] = [$generar('ARA0000061'), $generar('ARA0000062')];
        $total = count($uno);
        $quedan = fn (array $ids) => DB::table('cuentas_por_cobrar')->whereIn('id', $ids)->count();
        $this->entrarComo('Secretaría');
        $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $uno[0], 'concepto' => 'Abono', 'monto_pago' => 5])->assertCreated();

        $this->postJson("/api/cuentas-por-cobrar/{$uno[0]}/quitar")->assertUnprocessable()->assertJsonValidationErrors('cuenta');
        $this->postJson("/api/cuentas-por-cobrar/{$uno[1]}/quitar")->assertOk()->assertJson(['quitados' => 1]);
        $this->assertSame($total - 1, $quedan($uno));
        // Las demás cuotas sin pagos se quitan juntas; la que tiene un pago y las de otro estudiante se conservan.
        $this->postJson("/api/cuentas-por-cobrar/{$uno[2]}/quitar", ['todas' => true])->assertOk()->assertJson(['quitados' => $total - 2]);
        $this->assertSame(1, $quedan($uno));
        $this->assertSame($total, $quedan($otro));

        $this->entrarComo('Docente', 'aranceles-docente');
        $this->postJson("/api/cuentas-por-cobrar/{$otro[0]}/quitar")->assertForbidden();
    }

    public function test_la_auditoria_registra_quien_cambia_aranceles_cobros_pagos_y_descuentos(): void
    {
        $this->entrarComo('Secretaría', 'secretaria-auditada');
        $quien = DB::table('usuarios')->where('nombre_usuario', 'secretaria-auditada')->value('id');
        $eventos = function () use (&$desde, $quien) {
            $filas = DB::table('auditoria')->where('id', '>', $desde)->orderBy('id')->get();
            $desde = $filas->max('id') ?? $desde;
            $this->assertSame([$quien], $filas->pluck('id_usuario')->unique()->values()->all());

            return $filas->map(fn ($f) => [$f->accion, $f->nombre_tabla, $f->operacion, $f->referencia])->all();
        };
        $desde = (int) DB::table('auditoria')->max('id');
        $arancel = $this->postJson('/api/aranceles-base', [
            'id_ciclo' => $this->ciclo, 'nombre_concepto' => 'Paseo', 'monto_estandar' => 40, 'dia_vencimiento_mes' => 20,
            'fecha_vencimiento' => '2026-06-20', 'recargo_mora' => 5, 'tipo_cobro' => 'unico',
        ])->assertCreated()->json('id');
        $this->assertSame([['Crear', 'aranceles_base', null, 'Paseo']], $eventos());

        $estudiante = $this->estudiante('ARA0000071');
        $persona = DB::table('estudiantes')->where('id', $estudiante)->first();
        $cobro = "{$persona->nombres} {$persona->apellidos} · Paseo 2026";
        DB::table('matriculas')->insert(['id_estudiante' => $estudiante, 'id_ciclo' => $this->ciclo, 'id_seccion' => $this->seccion, 'estado' => true]);
        $this->postJson("/api/aranceles-base/{$arancel}/asignar", ['alcance' => 'todos'])->assertOk();
        $this->assertSame([['Crear', 'cuentas_por_cobrar', 'Asignó un arancel', $cobro]], $eventos());
        $cuenta = DB::table('cuentas_por_cobrar')->where('id_arancel', $arancel)->value('id');

        // Un pago deja un solo evento: el saldo de la cuenta es consecuencia suya. Lo mismo un descuento.
        $pago = $this->postJson('/api/pagos', ['id_cuenta_cobrar' => $cuenta, 'concepto' => 'Abono', 'monto_pago' => 10])->assertCreated()->json();
        $this->assertSame([['Crear', 'pagos', null, "{$cobro} · {$pago['numero_comprobante']}"]], $eventos());
        $this->deleteJson("/api/pagos/{$pago['id']}")->assertNoContent();
        $this->assertSame([['Eliminar', 'pagos', null, "{$cobro} · {$pago['numero_comprobante']}"]], $eventos());
        $this->postJson('/api/descuentos-alumnos', ['id_estudiante' => $estudiante, 'id_arancel' => $arancel,
            'porcentaje_descuento' => 50, 'motivo' => 'Beca'])->assertCreated();
        $this->assertSame([['Crear', 'descuentos_alumnos', null, "{$persona->nombres} {$persona->apellidos} · Paseo"]], $eventos());

        // Que una cuenta venza al consultarla no es un cambio hecho por una persona.
        Carbon::setTestNow(Carbon::parse('2026-07-01 10:00:00', 'America/El_Salvador'));
        $this->getJson('/api/cuentas-por-cobrar')->assertOk();
        $this->assertSame($desde, (int) DB::table('auditoria')->max('id'));

        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/reagendar", ['dias' => 15])->assertOk();
        $this->assertSame([['Actualizar', 'cuentas_por_cobrar', 'Reagendó un cobro', $cobro]], $eventos());
        foreach ([[false, 'Desactivó un arancel'], [true, 'Activó un arancel']] as [$activo, $operacion]) {
            $this->patchJson("/api/aranceles-base/{$arancel}/estado", ['activo' => $activo])->assertOk();
            $this->assertSame([
                ['Actualizar', 'aranceles_base', $operacion, 'Paseo'], ['Actualizar', 'cuentas_por_cobrar', $operacion, $cobro],
            ], $eventos());
        }
        $this->postJson("/api/cuentas-por-cobrar/{$cuenta}/quitar")->assertOk();
        $this->assertSame([['Eliminar', 'cuentas_por_cobrar', 'Quitó un cobro', $cobro]], $eventos());

        $this->getJson('/api/auditoria')->assertForbidden();
    }

    private function entrarComo(string $rol, string $usuario = 'aranceles-otro-rol'): void
    {
        $id = DB::table('roles')->where('nombre', $rol)->value('id') ?? DB::table('roles')->insertGetId(['nombre' => $rol]);
        Sanctum::actingAs(Usuario::create([
            'id_rol' => $id, 'nombre_usuario' => $usuario, 'correo' => "{$usuario}@colegiometodista.test",
            'contrasena' => Hash::make('password123'), 'activo' => true,
        ]));
    }

    private function arancel(string $concepto, float $monto, string $tipo, float $mora = 10): int
    {
        return DB::table('aranceles_base')->insertGetId([
            'id_ciclo' => $this->ciclo, 'nombre_concepto' => $concepto, 'monto_estandar' => $monto,
            'dia_vencimiento_mes' => 10, 'fecha_vencimiento' => $tipo === 'unico' ? '2026-06-20' : null,
            'recargo_mora' => $mora, 'tipo_cobro' => $tipo,
        ]);
    }

    private function estudiante(string $nie): int
    {
        return DB::table('estudiantes')->insertGetId(['codigo_nie' => $nie, 'nombres' => 'Alumno', 'apellidos' => 'Aranceles', 'activo' => true]);
    }
}
