<?php

namespace Tests\Feature;

use App\Jobs\EnviarCredencialesCorreo;
use App\Services\NotificacionCorreoService;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;

class CuentaYPerfilTest extends SeguridadTestCase
{
    public function test_cuenta_nueva_envia_la_contrasena_sin_guardarla(): void
    {
        Queue::fake();
        config(['services.n8n.account_webhook_url' => 'http://n8n.test/cuenta', 'app.frontend_url' => 'https://colegio.test/']);
        Sanctum::actingAs($this->usuario());
        $rol = $this->usuario('Secretaria')->id_rol;
        $nombre = 'nueva-'.uniqid();

        $id = $this->postJson('/api/usuarios', [
            'nombre_usuario' => $nombre, 'correo' => $nombre.'@colegio.test', 'id_rol' => $rol, 'contrasena' => 'Clave$1Secreta',
        ])->assertCreated()->assertJsonMissingPath('contrasena')->json('id');

        $aviso = DB::table('notificaciones')->where('id_usuario_destino', $id)->sole();
        $this->assertSame('cuenta_creada', $aviso->tipo);
        $this->assertStringNotContainsString('Clave$1Secreta', $aviso->contenido);
        $this->assertStringContainsString('https://colegio.test/login', $aviso->contenido);

        $trabajo = Queue::pushed(EnviarCredencialesCorreo::class)->sole();
        $this->assertInstanceOf(ShouldBeEncrypted::class, $trabajo);
        Http::fake(['n8n.test/*' => Http::response()]);
        $trabajo->handle(app(NotificacionCorreoService::class));
        Http::assertSent(fn ($r) => $r['correo'] === $nombre.'@colegio.test'
            && str_contains($r['contenido'], 'Contraseña: Clave$1Secreta') && str_contains($r['contenido'], "Usuario: {$nombre}"));
        $this->assertSame('enviado', DB::table('notificaciones')->where('id', $aviso->id)->value('estado_envio'));

        // Editar la cuenta no vuelve a enviar el correo.
        $this->putJson("/api/usuarios/{$id}", ['contrasena' => 'OtraClave123'])->assertOk();
        Queue::assertPushed(EnviarCredencialesCorreo::class, 1);
    }

    public function test_responsable_con_cuenta_recibe_el_correo_y_sin_correo_no(): void
    {
        Queue::fake();
        config(['services.n8n.account_webhook_url' => 'http://n8n.test/cuenta']);
        Sanctum::actingAs($this->usuario());
        $this->usuario('Encargado');
        $crear = fn (string $dui, ?string $correo) => $this->postJson('/api/familias', [
            'nombres' => 'Rosa', 'apellidos' => 'Prueba', 'dui' => $dui, 'activo' => true,
            'usuario' => ['correo' => $correo, 'contrasena' => 'password123'],
        ])->assertCreated();

        $crear('91000001-1', null);
        Queue::assertNothingPushed();
        $crear('91000002-2', uniqid().'@colegio.test');
        Queue::assertPushed(EnviarCredencialesCorreo::class, 1);
    }

    public function test_cada_rol_ve_sus_datos(): void
    {
        $grupo = $this->grupo();
        $valores = fn () => collect($this->getJson('/api/perfil')->assertOk()->assertDontSee('contrasena')->json('secciones'))
            ->flatMap(fn ($s) => $s['datos'])->pluck('valor', 'etiqueta');

        Sanctum::actingAs($grupo['docente']);
        $this->assertSame((string) $grupo['docente']->id, $valores()['DUI']);
        Sanctum::actingAs($grupo['estudiante']);
        $this->assertSame((string) $grupo['estudiante']->id, $valores()['NIE']);
        $this->assertStringContainsString('Sección A', $valores()['Grado y sección']);
        foreach (['Administrador', 'Secretaria', 'Encargado'] as $rol) {
            $usuario = $this->usuario($rol);
            Sanctum::actingAs($usuario);
            $this->assertSame($usuario->nombre_usuario, $valores()['Nombre de usuario']);
        }
    }

    public function test_cambiar_contrasena_conserva_esta_sesion_y_cierra_las_demas(): void
    {
        $usuario = $this->usuario('Estudiante');
        $usuario->createToken('otro');
        $web = $this->withHeader('Origin', 'http://localhost:5173');
        $web->postJson('/api/auth/sesion', ['identificador' => $usuario->correo, 'contrasena' => 'password123'])->assertOk();
        $cambiar = fn (string $actual, string $nueva, ?string $repetida = null) => $web->putJson('/api/perfil/contrasena', [
            'contrasena_actual' => $actual, 'contrasena' => $nueva, 'contrasena_confirmation' => $repetida ?? $nueva,
        ]);

        $cambiar('equivocada', 'NuevaClave1')->assertUnprocessable()->assertJsonValidationErrors('contrasena_actual');
        $cambiar('password123', 'NuevaClave1', 'distinta1')->assertUnprocessable()->assertJsonValidationErrors('contrasena');
        $cambiar('password123', 'password123')->assertUnprocessable()->assertJsonValidationErrors('contrasena');
        $cambiar('password123', 'NuevaClave1')->assertNoContent();

        $this->app['auth']->forgetGuards();
        $web->getJson('/api/auth/me')->assertOk();
        $this->assertSame(0, DB::table('personal_access_tokens')->where('tokenable_id', $usuario->id)->count());
        $web->postJson('/api/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $web->postJson('/api/auth/sesion', ['identificador' => $usuario->correo, 'contrasena' => 'password123'])->assertUnauthorized();
        $web->postJson('/api/auth/sesion', ['identificador' => $usuario->correo, 'contrasena' => 'NuevaClave1'])->assertOk();
    }
}
