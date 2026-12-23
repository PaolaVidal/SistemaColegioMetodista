<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

class EntregasYNipTest extends SeguridadTestCase
{
    public function test_numero_de_entregas_por_nivel(): void
    {
        Storage::fake('local');
        $grupo = $this->grupo();
        $clase = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        $grado = DB::table('secciones')->where('id', $clase->id_seccion)->value('id_grado');
        $entregas = fn (string $nivel) => collect($this->getJson('/api/entregas-planificacion')->assertOk()->json())
            ->where('id_ciclo', $clase->id_ciclo)->where('nivel', $nivel)->values();
        $subir = fn (int $entrega) => $this->postJson('/api/planificaciones', [
            'clases' => [$grupo['asignacion']], 'titulo' => 'Plan', 'entrega' => $entrega,
            'archivo' => UploadedFile::fake()->create('plan.pdf', 10, 'application/pdf'),
        ]);

        // Por defecto: 3 en general y 4 en bachillerato, de principio a fin del ciclo y sin huecos.
        Sanctum::actingAs($grupo['docente']);
        $this->assertCount(4, $entregas('bachillerato'));
        $general = $entregas('general');
        $this->assertCount(3, $general);
        $this->assertSame('2026-01-01', $general[0]['fecha_inicio']);
        $this->assertSame('2026-11-30', $general[2]['fecha_fin']);
        $this->assertSame(date('Y-m-d', strtotime($general[0]['fecha_fin'].' +1 day')), $general[1]['fecha_inicio']);

        $subir(4)->assertUnprocessable()->assertJsonValidationErrors('entrega');
        $id = $subir(3)->assertCreated()->assertJsonPath('0.fecha_fin', '2026-11-30')->json('0.id');

        // El mismo grado, ya de bachillerato, admite la cuarta.
        DB::table('grados')->where('id', $grado)->update(['nombre' => '1 Bachillerato '.$grado]);
        $cuarta = $subir(4)->assertCreated()->json('0.id');
        DB::table('planificaciones')->where('id', $cuarta)->delete();
        DB::table('grados')->where('id', $grado)->update(['nombre' => 'Basico '.$grado]);

        $ruta = "/api/entregas-planificacion/{$clase->id_ciclo}";
        $rangos = [
            ['fecha_inicio' => '2026-01-01', 'fecha_fin' => '2026-02-28'],
            ['fecha_inicio' => '2026-03-01', 'fecha_fin' => '2026-04-30'],
            ['fecha_inicio' => '2026-05-01', 'fecha_fin' => '2026-06-30'],
            ['fecha_inicio' => '2026-07-01', 'fecha_fin' => '2026-08-31'],
            ['fecha_inicio' => '2026-09-01', 'fecha_fin' => '2026-11-30'],
        ];
        $this->putJson($ruta, ['nivel' => 'general', 'entregas' => $rangos])->assertForbidden();

        Sanctum::actingAs($this->usuario());
        $this->putJson($ruta, ['nivel' => 'general', 'entregas' => $rangos])->assertOk();
        $this->assertCount(5, $entregas('general'));
        $this->assertCount(4, $entregas('bachillerato'));
        $this->assertSame('2026-05-01', DB::table('planificaciones')->where('id', $id)->value('fecha_inicio'));

        // No se reduce por debajo de lo ya subido, ni se aceptan fechas cruzadas.
        $this->putJson($ruta, ['nivel' => 'general', 'entregas' => array_slice($rangos, 0, 2)])
            ->assertUnprocessable()->assertJsonValidationErrors('entregas');
        $this->putJson($ruta, ['nivel' => 'general', 'entregas' => [$rangos[1], $rangos[0], $rangos[2]]])
            ->assertUnprocessable()->assertJsonValidationErrors('entregas');
        $this->putJson($ruta, ['nivel' => 'general', 'entregas' => array_slice($rangos, 0, 3)])->assertOk();
        $this->assertCount(3, $entregas('general'));
    }

    public function test_nip_de_docente(): void
    {
        Sanctum::actingAs($this->usuario());
        $datos = fn (string $dui, ?string $nip) => [
            'dui' => $dui, 'nombres' => 'Ana', 'apellidos' => 'Prueba', 'telefono' => '7000-0000', 'nip' => $nip,
        ];

        $this->postJson('/api/docentes', $datos('90000001-1', '12345678'))->assertUnprocessable()->assertJsonValidationErrors('nip');
        $this->postJson('/api/docentes', $datos('90000001-1', '1234567890'))->assertUnprocessable()->assertJsonValidationErrors('nip');
        $id = $this->postJson('/api/docentes', $datos('90000001-1', 'zz1234567'))->assertCreated()
            ->assertJsonPath('nip', 'ZZ1234567')->json('id');
        $this->postJson('/api/docentes', $datos('90000002-2', 'ZZ1234567'))->assertUnprocessable()->assertJsonValidationErrors('nip');
        $this->putJson("/api/docentes/{$id}", ['nip' => 'ZZ1234567'])->assertOk();
        $this->postJson('/api/docentes', $datos('90000002-2', null))->assertCreated();
    }
}
