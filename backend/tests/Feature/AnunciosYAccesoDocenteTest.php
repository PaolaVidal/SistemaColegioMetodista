<?php

namespace Tests\Feature;

use App\Support\HoraEscolar;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class AnunciosYAccesoDocenteTest extends SeguridadTestCase
{
    public function test_cada_rol_ve_solo_los_anuncios_dirigidos_a_el(): void
    {
        $admin = $this->usuario();
        Sanctum::actingAs($admin);
        $crear = fn (string $titulo, ?string $destino) => $this->postJson('/api/anuncios', array_filter([
            'autor_id' => $admin->id, 'titulo' => $titulo, 'contenido' => 'Texto', 'fecha_publicacion' => now(HoraEscolar::ZONA)->subHour()->toDateTimeString(),
            'destinatarios' => $destino,
        ]));
        $crear('General', null)->assertCreated()->assertJsonPath('destinatarios', 'todos');
        $crear('Docentes', 'docente')->assertCreated()->assertJsonPath('destinatarios', 'docente');
        $crear('Familias', 'responsable, estudiante,estudiante')->assertCreated()->assertJsonPath('destinatarios', 'estudiante,responsable');
        $crear('Completo', 'secretaria,docente,estudiante,responsable')->assertCreated()->assertJsonPath('destinatarios', 'todos');
        $crear('Malo', 'administrador')->assertUnprocessable()->assertJsonValidationErrors('destinatarios');
        $crear('Vacio', ' , ')->assertUnprocessable();

        $titulos = function (string $rol) {
            $this->app['auth']->forgetGuards();
            Sanctum::actingAs($this->usuario($rol));

            return collect($this->getJson('/api/anuncios?per_page=100')->assertOk()->json('data'))->pluck('titulo')->sort()->values()->all();
        };
        $this->assertSame(['Completo', 'Docentes', 'General'], $titulos('Docente'));
        $this->assertSame(['Completo', 'General'], $titulos('Secretaría'));
        $this->assertSame(['Completo', 'Familias', 'General'], $titulos('Estudiante'));
        $this->assertSame(['Completo', 'Familias', 'General'], $titulos('Encargado'));
        $this->assertCount(4, $titulos('Administrador'));
    }

    public function test_docente_inactivo_no_inicia_sesion_y_se_le_dice_la_razon(): void
    {
        $usuario = $this->usuario('Docente');
        $id = DB::table('docente')->insertGetId([
            'id_usuario' => $usuario->id, 'dui' => (string) $usuario->id, 'nombres' => 'Doc', 'apellidos' => 'Inactivo',
            'telefono' => '70000000', 'activo' => true,
        ]);
        $token = $this->postJson('/api/auth/login', ['correo' => $usuario->correo, 'contrasena' => 'password123'])->assertOk()->json('token');

        DB::table('docente')->where('id', $id)->update(['activo' => false]);
        $this->conToken('GET', '/api/auth/me', $token)->assertForbidden()->assertJsonPath('message', fn ($m) => str_contains($m, 'perfil de docente está inactivo'));
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', ['correo' => $usuario->correo, 'contrasena' => 'password123'])
            ->assertForbidden()->assertJsonPath('message', fn ($m) => str_contains($m, 'perfil de docente está inactivo'));
        // Con una contraseña incorrecta no se revela nada sobre la cuenta.
        $this->postJson('/api/auth/login', ['correo' => $usuario->correo, 'contrasena' => 'otra-clave'])->assertUnauthorized();

        DB::table('docente')->where('id', $id)->update(['activo' => true]);
        $this->postJson('/api/auth/login', ['correo' => $usuario->correo, 'contrasena' => 'password123'])->assertOk();
    }

    public function test_docente_marca_enterado_y_el_administrador_lo_ve(): void
    {
        $admin = $this->usuario();
        $nuevo = fn (string $destino, string $fecha) => DB::table('anuncios')->insertGetId([
            'autor_id' => $admin->id, 'titulo' => 'A', 'contenido' => 'B', 'fecha_publicacion' => $fecha, 'destinatarios' => $destino,
        ]);
        $paraDocentes = $nuevo('docente', now(HoraEscolar::ZONA)->subHour());
        $paraFamilias = $nuevo('estudiante,responsable', now(HoraEscolar::ZONA)->subHour());
        $programado = $nuevo('todos', now(HoraEscolar::ZONA)->addDay());
        $docentes = [];
        foreach ([true, true, false] as $i => $activo) {
            $usuario = $this->usuario('Docente');
            DB::table('docente')->insert([
                'id_usuario' => $usuario->id, 'dui' => (string) $usuario->id, 'nombres' => "Doc{$i}", 'apellidos' => 'Prueba',
                'telefono' => '70000000', 'activo' => $activo,
            ]);
            $docentes[] = $usuario;
        }

        Sanctum::actingAs($docentes[0]);
        $this->postJson("/api/anuncios/{$paraDocentes}/enterado")->assertOk()->assertJsonStructure(['enterado_en']);
        $this->postJson("/api/anuncios/{$paraDocentes}/enterado")->assertOk();
        $this->postJson("/api/anuncios/{$paraFamilias}/enterado")->assertNotFound();
        $this->postJson("/api/anuncios/{$programado}/enterado")->assertNotFound();
        $this->getJson('/api/anuncios/mis-enterados')->assertOk()->assertJsonCount(1);
        $this->getJson("/api/anuncios/{$paraDocentes}/enterados")->assertForbidden();
        $this->assertSame(1, DB::table('anuncio_enterados')->where('id_anuncio', $paraDocentes)->count());

        $this->app['auth']->forgetGuards();
        Sanctum::actingAs($this->usuario('Encargado'));
        $this->postJson("/api/anuncios/{$paraFamilias}/enterado")->assertForbidden();

        $this->app['auth']->forgetGuards();
        Sanctum::actingAs($admin);
        $resumen = $this->getJson('/api/anuncios/enterados')->assertOk()->json();
        $this->assertArrayNotHasKey((string) $paraFamilias, $resumen);
        $this->assertSame(1, $resumen[$paraDocentes]['enterados']);
        $detalle = $this->getJson("/api/anuncios/{$paraDocentes}/enterados")->assertOk()->assertJsonPath('aplica', true)->json('docentes');
        $nombres = array_column($detalle, 'nombres');
        $this->assertContains('Doc0', $nombres);
        $this->assertContains('Doc1', $nombres);
        $this->assertNotContains('Doc2', $nombres);
        $this->assertSame('Doc0', $detalle[0]['nombres']);
        $this->assertNotNull($detalle[0]['enterado_en']);
        $this->getJson("/api/anuncios/{$paraFamilias}/enterados")->assertOk()->assertJsonPath('aplica', false);
        $this->deleteJson("/api/anuncios/{$paraDocentes}")->assertSuccessful();
        $this->assertSame(0, DB::table('anuncio_enterados')->count());
    }
}
