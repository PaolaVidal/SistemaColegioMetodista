<?php

namespace Tests\Feature;

use App\Services\Asistente\EnrutadorReglas;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;

class AsistenteVirtualTest extends SeguridadTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Las decisiones del modelo se guardan en caché: cada prueba empieza sin ellas.
        config(['cache.default' => 'array']);
    }

    private function pregunta(string $texto): array
    {
        return ['mensajes' => [['rol' => 'usuario', 'contenido' => $texto]]];
    }

    /** El modelo simulado responde con la decisión en JSON, como lo exige el formato enviado a Ollama. */
    private function modeloQueElige(string $herramienta, string $nombre = ''): void
    {
        Http::fake(['*/api/chat' => Http::response(['message' => ['role' => 'assistant', 'content' => json_encode([
            'herramienta' => $herramienta, 'nombre' => $nombre,
        ])]])]);
    }

    /** Consultas que el modelo podía elegir (el "enum" del esquema JSON de la última solicitud). */
    private function herramientasEnviadas(): array
    {
        // Si ninguna consulta sirve hay una segunda solicitud (ayuda), que no lleva la lista de consultas.
        $ultima = Http::recorded(fn (Request $r) => isset($r->data()['format']['properties']['herramienta']))->last()[0];

        return array_values(array_diff($ultima->data()['format']['properties']['herramienta']['enum'], ['ninguna']));
    }

    public function test_solo_administracion_docentes_y_secretaria_pueden_usarlo(): void
    {
        Http::fake();
        foreach (['Estudiante', 'Encargado'] as $rol) {
            Sanctum::actingAs($this->usuario($rol));
            $this->postJson('/api/asistente/chat', $this->pregunta('Hola'))->assertForbidden();
            $this->getJson('/api/asistente/estado')->assertForbidden();
        }
        Http::assertNothingSent();
    }

    public function test_cada_rol_recibe_solo_las_consultas_que_puede_leer(): void
    {
        $roles = ['Docente' => [], 'Secretaría' => [], 'Administrador' => []];
        foreach (array_keys($roles) as $rol) {
            $this->modeloQueElige('ninguna');
            Sanctum::actingAs($this->usuario($rol));
            // Una pregunta que las reglas no reconocen llega al modelo con la lista de consultas del rol.
            $this->postJson('/api/asistente/chat', $this->pregunta('¿Cómo estará el clima?'))->assertOk()
                ->assertJsonPath('respuesta', fn ($texto) => str_contains($texto, 'No tengo una consulta'));
            $roles[$rol] = $this->herramientasEnviadas();
        }

        $this->assertContains('notas_estudiante', $roles['Docente']);
        $this->assertNotContains('cuentas_pendientes', $roles['Docente']);
        $this->assertNotContains('resumen_pagos', $roles['Docente']);
        $this->assertContains('cuentas_pendientes', $roles['Secretaría']);
        $this->assertNotContains('encargados_grado', $roles['Secretaría']);
        $this->assertContains('encargados_grado', $roles['Administrador']);
    }

    public function test_el_docente_solo_ve_estudiantes_de_sus_secciones(): void
    {
        $grupo = $this->grupo();
        $ciclo = DB::table('asignaciones_cursos')->where('id', $grupo['asignacion'])->value('id_ciclo');
        $grado = DB::table('grados')->insertGetId(['nombre' => 'Ajeno'.$grupo['alumno']]);
        $seccion = DB::table('secciones')->insertGetId(['id_grado' => $grado, 'id_ciclo' => $ciclo, 'nombre' => 'B']);
        $ajeno = DB::table('estudiantes')->insertGetId(['codigo_nie' => 'X'.$grupo['alumno'], 'nombres' => 'Otro', 'apellidos' => 'Ajeno']);
        DB::table('matriculas')->insert(['id_estudiante' => $ajeno, 'id_ciclo' => $ciclo, 'id_seccion' => $seccion]);

        $this->modeloQueElige('buscar_estudiantes', 'ninguno');
        Sanctum::actingAs($grupo['docente']);
        $filas = $this->postJson('/api/asistente/chat', $this->pregunta('¿Qué estudiantes tengo?'))
            ->assertOk()->assertJsonPath('respuesta', fn ($texto) => str_contains($texto, 'Prueba, Alumno'))->json('resultados.0.filas');

        $nombres = array_column($filas, 0);
        $this->assertContains('Prueba, Alumno', $nombres);
        $this->assertNotContains('Ajeno, Otro', $nombres);

        // La secretaría sí ve a ambos.
        Sanctum::actingAs($this->usuario('Secretaría'));
        $nombres = array_column($this->postJson('/api/asistente/chat', $this->pregunta('Estudiantes'))->json('resultados.0.filas'), 0);
        $this->assertContains('Ajeno, Otro', $nombres);
    }

    public function test_una_consulta_sin_permiso_pedida_por_el_modelo_no_se_ejecuta(): void
    {
        $grupo = $this->grupo();
        $this->modeloQueElige('cuentas_pendientes');
        Sanctum::actingAs($grupo['docente']);

        $this->postJson('/api/asistente/chat', $this->pregunta('¿Me cuentas lo financiero?'))
            ->assertOk()->assertJsonPath('resultados', [])
            ->assertJsonPath('respuesta', 'Esa consulta no está disponible para su rol.');
        Http::assertSent(fn (Request $r) => ! in_array('cuentas_pendientes', $r->data()['format']['properties']['herramienta']['enum'], true));
    }

    public function test_notas_del_estudiante_con_promedio_ponderado(): void
    {
        $grupo = $this->grupo();
        DB::table('calificaciones')->insert(['id_evaluacion' => $grupo['evaluacion'], 'id_matricula' => $grupo['matricula'], 'nota' => 7.5]);
        $this->modeloQueElige('notas_estudiante', 'Alumno Prueba');
        Sanctum::actingAs($grupo['docente']);

        $this->postJson('/api/asistente/chat', $this->pregunta('Notas de Alumno Prueba'))
            ->assertOk()
            ->assertJsonPath('resultados.0.columnas', ['Asignatura', 'Período 1', 'Promedio'])
            ->assertJsonPath('resultados.0.filas.0', ['Prueba', 7.5, 7.5])
            ->assertJsonPath('respuesta', fn ($texto) => str_contains($texto, '7.5'));
    }

    public function test_las_preguntas_comunes_se_responden_sin_usar_el_modelo(): void
    {
        $grupo = $this->grupo();
        Http::fake();
        Sanctum::actingAs($grupo['docente']);
        foreach (['Hola', '¿Cuál es mi horario del lunes?', '¿Qué clases tengo este año?', '¿Qué estudiantes están en riesgo?'] as $texto) {
            $this->postJson('/api/asistente/chat', $this->pregunta($texto))->assertOk();
        }
        // Un tema sin permiso se dice claramente, sin mostrar otra consulta en su lugar.
        $this->postJson('/api/asistente/chat', $this->pregunta('¿Qué cuentas están vencidas?'))->assertOk()
            ->assertJsonPath('resultados', [])->assertJsonPath('respuesta', 'Esa consulta no está disponible para su rol.');
        Http::assertNothingSent();
    }

    public function test_una_pregunta_negada_no_muestra_lo_contrario(): void
    {
        Http::fake();
        Sanctum::actingAs($this->usuario());

        foreach (['¿Qué estudiantes no tienen faltas?', '¿Quiénes tienen los mejores promedios?'] as $texto) {
            $this->postJson('/api/asistente/chat', $this->pregunta($texto))->assertOk()->assertJsonPath('resultados', [])
                ->assertJsonPath('respuesta', fn ($r) => str_starts_with($r, 'No tengo una consulta para eso'));
        }
        Http::assertNothingSent();
    }

    public function test_hoy_usa_la_fecha_de_el_salvador(): void
    {
        $this->travelTo('2026-12-16 02:00:00'); // Martes 15, 8 p. m. en El Salvador.
        $reglas = app(EnrutadorReglas::class);

        $this->assertSame('Martes', $reglas->dia('que me toca hoy'));
        $this->assertSame(['desde' => '2026-12-15', 'hasta' => '2026-12-15'], $reglas->fechas('cuanto se cobro hoy'));
    }

    public function test_la_precarga_se_repite_solo_si_hace_falta(): void
    {
        $this->usuario();
        $modelo = ['models' => [['name' => config('services.ollama.model')]]];
        Http::fake([
            '*/api/tags' => Http::response($modelo),
            '*/api/ps' => Http::sequence()->push($modelo)->push(['models' => []]),
            '*/api/chat' => Http::response(['message' => ['content' => '{"herramienta":"ninguna","nombre":""}']]),
        ]);
        $cargas = fn () => Http::recorded(fn (Request $r) => str_ends_with($r->url(), '/api/chat'))->count();

        $this->artisan('asistente:precalentar')->assertSuccessful();
        $primera = $cargas();
        $this->assertGreaterThan(0, $primera);
        $this->artisan('asistente:precalentar')->assertSuccessful(); // Sigue cargado: no hace nada.
        $this->assertSame($primera, $cargas());
        $this->artisan('asistente:precalentar')->assertSuccessful(); // Ollama se reinició.
        $this->assertSame($primera * 2, $cargas());
    }

    public function test_avisa_que_puede_tardar_y_sugiere_un_apartado(): void
    {
        $this->modeloQueElige('docentes');
        Sanctum::actingAs($this->usuario());
        $pregunta = $this->pregunta('Chicos flojos según su criterio');

        // Primero responde enseguida, sin usar el modelo.
        $this->postJson('/api/asistente/chat', $pregunta + ['esperar' => false])->assertOk()->assertJsonPath('pendiente', true)
            ->assertJsonPath('enlaces.0.ruta', '/admin/calificaciones')
            ->assertJsonPath('respuesta', fn ($r) => str_contains($r, 'puede tardar') && str_contains($r, 'Calificaciones'));
        Http::assertNothingSent();

        // Luego, con "esperar", entrega la respuesta.
        $this->postJson('/api/asistente/chat', $pregunta + ['esperar' => true])->assertOk()->assertJsonPath('pendiente', false);
        Http::assertSentCount(1);
    }

    public function test_orienta_sobre_el_uso_del_sistema_segun_el_rol(): void
    {
        Http::fake();
        Sanctum::actingAs($this->usuario());
        $this->postJson('/api/asistente/chat', $this->pregunta('¿Cómo registro una matrícula?'))->assertOk()
            ->assertJsonPath('enlaces.0.ruta', '/admin/matriculas')->assertJsonPath('resultados', [])
            ->assertJsonPath('respuesta', fn ($r) => str_contains($r, '«Registrar matrícula»'));

        // Al docente no se le manda a un apartado que no tiene.
        Sanctum::actingAs($this->usuario('Docente'));
        $r = $this->postJson('/api/asistente/chat', $this->pregunta('¿Cómo registro una matrícula?'))->assertOk()
            ->assertJsonPath('respuesta', fn ($r) => str_contains($r, 'le corresponde a la administración'));
        $this->assertStringNotContainsString('/admin', json_encode($r->json('enlaces'), JSON_UNESCAPED_SLASHES));
        $this->postJson('/api/asistente/chat', $this->pregunta('¿Dónde paso lista?'))->assertJsonPath('enlaces.0.ruta', '/docente/asistencias');
        Http::assertNothingSent();
    }

    public function test_sin_consulta_disponible_el_modelo_contesta_o_se_usa_la_guia(): void
    {
        Http::fake(['*/api/chat' => Http::sequence()
            ->push(['message' => ['content' => '{"herramienta":"ninguna","nombre":""}']])
            ->push(['message' => ['content' => '{"tema":"ninguno","respuesta":"No tengo datos del clima."}']])
            ->push(['message' => ['content' => '{"herramienta":"ninguna","nombre":""}']])
            ->push(['message' => ['content' => '{"tema":"ninguno","respuesta":"El sistema no calcula la mora."}']])]);
        Sanctum::actingAs($this->usuario());

        $this->postJson('/api/asistente/chat', $this->pregunta('¿Qué clima hará?'))->assertOk()->assertJsonPath('respuesta', 'No tengo datos del clima.');
        // Lo que el modelo afirme sobre el sistema no se muestra: se usa la guía.
        $this->postJson('/api/asistente/chat', $this->pregunta('¿El sistema calcula los aranceles solo?'))->assertOk()
            ->assertJsonPath('enlaces.0.ruta', '/admin/pagos')->assertJsonPath('respuesta', fn ($r) => ! str_contains($r, 'no calcula'));
    }

    public function test_responde_503_si_el_modelo_no_esta_disponible(): void
    {
        Http::fake(['*/api/chat' => Http::response('caído', 500)]);
        Sanctum::actingAs($this->usuario());

        $this->postJson('/api/asistente/chat', $this->pregunta('¿Cómo estará el clima?'))->assertStatus(503);
    }

    public function test_valida_el_historial(): void
    {
        Http::fake();
        Sanctum::actingAs($this->usuario());

        $this->postJson('/api/asistente/chat', ['mensajes' => [['rol' => 'asistente', 'contenido' => 'Hola']]])->assertStatus(422);
        $this->postJson('/api/asistente/chat', $this->pregunta(str_repeat('a', 501)))->assertStatus(422);
        Http::assertNothingSent();
    }
}
