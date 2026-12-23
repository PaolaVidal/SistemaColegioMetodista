<?php

namespace Tests\Feature;

use App\Models\Usuario;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class RelevoDocenteTest extends SeguridadTestCase
{
    private const TABLAS = ['evaluaciones', 'calificaciones', 'asistencias', 'tareas', 'planificaciones', 'documentos_docentes', 'demeritos', 'horarios'];

    private array $grupo;

    private int $anterior;

    private int $nuevo;

    private Usuario $usuarioNuevo;

    private int $tarea;

    private int $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->grupo = $this->grupo();
        $asignacion = $this->grupo['asignacion'];
        $this->anterior = (int) DB::table('asignaciones_cursos')->where('id', $asignacion)->value('id_docente');
        $this->usuarioNuevo = $this->usuario('Docente');
        $this->nuevo = DB::table('docente')->insertGetId([
            'id_usuario' => $this->usuarioNuevo->id, 'dui' => (string) $this->usuarioNuevo->id,
            'nombres' => 'Relevo', 'apellidos' => 'Nuevo', 'telefono' => '70000000', 'activo' => true,
        ]);
        DB::table('calificaciones')->insert(['id_evaluacion' => $this->grupo['evaluacion'], 'id_matricula' => $this->grupo['matricula'], 'nota' => 8]);
        DB::table('asistencias')->insert(['id_matricula' => $this->grupo['matricula'], 'id_asignacion_curso' => $asignacion, 'fecha' => '2026-03-02', 'estado' => 'Presente']);
        $this->tarea = DB::table('tareas')->insertGetId([
            'id_asignacion_curso' => $asignacion, 'titulo' => 'Ensayo', 'descripcion' => 'Escribir', 'fecha_publicacion' => '2026-03-01',
            'fecha_entrega' => '2026-03-09', 'estado' => 'publicada',
        ]);
        $documento = DB::table('documentos_docentes')->insertGetId([
            'id_docente' => $this->anterior, 'tipo_documento' => 'Planificación', 'nombre_archivo' => 'plan.pdf',
            'ruta_archivo' => 'planificaciones/prueba.pdf', 'fecha_subida' => now(),
        ]);
        $this->plan = DB::table('planificaciones')->insertGetId([
            'id_asignacion_curso' => $asignacion, 'titulo' => 'Plan', 'fecha_inicio' => '2026-01-01', 'id_documento_docente' => $documento, 'entrega' => 1,
        ]);
        DB::table('demeritos')->insert(['id_estudiante' => $this->grupo['alumno'], 'registrado_por' => $this->grupo['docente']->id, 'motivo' => 'Prueba']);
        $this->horario($asignacion, '08:00', '09:00');
        DB::table('docente')->where('id', $this->anterior)->update(['activo' => false]);
        Sanctum::actingAs($this->usuario());
    }

    public function test_reasignar_conserva_todos_los_registros_y_el_nuevo_docente_los_ve(): void
    {
        $clase = DB::table('asignaciones_cursos')->find($this->grupo['asignacion']);
        $encargo = DB::table('encargados_grado')->insertGetId([
            'id_ciclo' => $clase->id_ciclo, 'id_docente' => $this->anterior,
            'id_grado' => DB::table('secciones')->where('id', $clase->id_seccion)->value('id_grado'),
        ]);
        $antes = $this->contenido();

        $this->getJson("/api/docentes/{$this->anterior}/relevo")->assertOk()
            ->assertJsonPath('clases.0.id', $clase->id)->assertJsonPath('grados.0.id', $encargo);
        $this->reasignar($clase->id, $this->nuevo, [['id' => $encargo, 'id_docente' => $this->nuevo]])
            ->assertOk()->assertJsonCount(0, 'clases')->assertJsonCount(0, 'grados');

        $this->assertEquals($antes, $this->contenido());
        $this->assertDatabaseHas('encargados_grado', ['id' => $encargo, 'id_docente' => $this->nuevo]);
        $this->assertDatabaseHas('relevos_docente', [
            'id_asignacion_curso' => $clase->id, 'id_docente_anterior' => $this->anterior, 'id_docente_nuevo' => $this->nuevo,
        ]);

        Sanctum::actingAs($this->usuarioNuevo);
        $this->getJson("/api/evaluaciones/{$this->grupo['evaluacion']}/calificaciones")->assertOk();
        foreach (['calificaciones', 'asistencias', 'tareas', 'evaluaciones', 'demeritos'] as $recurso) {
            $this->getJson("/api/{$recurso}")->assertOk()->assertJsonPath('total', 1);
        }
        $this->getJson('/api/planificaciones')->assertOk()->assertJsonCount(1);
    }

    public function test_el_docente_nuevo_no_puede_borrar_lo_heredado_pero_si_lo_suyo(): void
    {
        $this->reasignar($this->grupo['asignacion'], $this->nuevo)->assertOk();
        Sanctum::actingAs($this->usuarioNuevo);

        $asistencia = DB::table('asistencias')->where('id_asignacion_curso', $this->grupo['asignacion'])->value('id');
        $nota = DB::table('calificaciones')->where('id_evaluacion', $this->grupo['evaluacion'])->value('id');
        foreach (["tareas/{$this->tarea}", "planificaciones/{$this->plan}", "asistencias/{$asistencia}", "calificaciones/{$nota}"] as $ruta) {
            $this->deleteJson("/api/{$ruta}")->assertForbidden();
        }
        // Editar el título no cambia al autor del documento.
        $this->postJson("/api/planificaciones/{$this->plan}", ['titulo' => 'Plan corregido'])->assertOk();
        $this->assertDatabaseHas('documentos_docentes', ['id_docente' => $this->anterior, 'nombre_archivo' => 'plan.pdf']);

        $propia = $this->postJson('/api/tareas', [
            'id_asignacion_curso' => $this->grupo['asignacion'], 'titulo' => 'Nueva', 'descripcion' => 'Leer',
            'fecha_publicacion' => '2026-04-01', 'fecha_entrega' => '2026-04-09', 'estado' => 'borrador',
        ])->assertCreated()->json('id');
        $this->deleteJson("/api/tareas/{$propia}")->assertNoContent();
    }

    public function test_no_se_reasigna_a_un_docente_ocupado_o_inactivo_y_no_queda_a_medias(): void
    {
        $clase = DB::table('asignaciones_cursos')->find($this->grupo['asignacion']);
        $otraClase = fn (int $docente) => DB::table('asignaciones_cursos')->insertGetId([
            'id_ciclo' => $clase->id_ciclo, 'id_seccion' => $clase->id_seccion, 'id_docente' => $docente,
            'id_asignatura' => DB::table('asignaturas')->insertGetId(['nombre' => 'Otra', 'codigo' => 'O'.random_int(1000, 999999)]),
        ]);
        $this->horario($otraClase($this->nuevo), '08:30', '09:30');
        $sinHorario = $otraClase($this->anterior);

        $opciones = collect($this->getJson("/api/docentes/{$this->anterior}/relevo")->json('clases'))->firstWhere('id', $clase->id);
        $this->assertSame('lunes 08:30–09:30', collect($opciones['docentes'])->firstWhere('id', $this->nuevo)['ocupado']);

        $this->postJson("/api/docentes/{$this->anterior}/relevo", ['grados' => [], 'clases' => [
            ['id' => $sinHorario, 'id_docente' => $this->nuevo], ['id' => $clase->id, 'id_docente' => $this->nuevo],
        ]])->assertUnprocessable()->assertJsonValidationErrors('id_docente');
        $this->assertDatabaseHas('asignaciones_cursos', ['id' => $sinHorario, 'id_docente' => $this->anterior]);

        $this->putJson("/api/asignaciones-cursos/{$clase->id}", ['id_docente' => $this->nuevo])->assertUnprocessable();
        DB::table('docente')->where('id', $this->nuevo)->update(['activo' => false]);
        $this->reasignar($sinHorario, $this->nuevo)->assertUnprocessable();

        Sanctum::actingAs($this->usuario('Secretaría'));
        $this->reasignar($sinHorario, $this->nuevo)->assertForbidden();
    }

    public function test_ninguna_eliminacion_arrastra_los_registros_del_docente(): void
    {
        $antes = $this->contenido();
        $this->deleteJson("/api/asignaciones-cursos/{$this->grupo['asignacion']}")->assertConflict();
        $this->deleteJson("/api/docentes/{$this->anterior}")->assertConflict();

        // Tampoco cuando ya no tiene clases a su cargo ni por sus documentos.
        $this->reasignar($this->grupo['asignacion'], $this->nuevo)->assertOk();
        $this->deleteJson("/api/docentes/{$this->anterior}")->assertConflict();
        DB::table('demeritos')->where('registrado_por', $this->grupo['docente']->id)->update(['registrado_por' => $this->usuarioNuevo->id]);
        $this->deleteJson("/api/docentes/{$this->anterior}")->assertConflict();
        $documento = DB::table('documentos_docentes')->where('id_docente', $this->anterior)->value('id');
        $this->deleteJson("/api/documentos-docentes/{$documento}")->assertConflict();
        $this->assertEquals(array_map('count', $antes), array_map('count', $this->contenido()));
    }

    private function reasignar(int $clase, int $docente, array $grados = [])
    {
        return $this->postJson("/api/docentes/{$this->anterior}/relevo", [
            'clases' => [['id' => $clase, 'id_docente' => $docente]], 'grados' => $grados,
        ]);
    }

    /** Todo lo registrado, fila por fila, para comparar antes y después. */
    private function contenido(): array
    {
        return collect(self::TABLAS)
            ->mapWithKeys(fn ($tabla) => [$tabla => DB::table($tabla)->orderBy('id')->get()->map(fn ($fila) => (array) $fila)->all()])->all();
    }

    private function horario(int $clase, string $inicio, string $fin): void
    {
        DB::table('horarios')->insert(['id_asignacion_curso' => $clase, 'dia_semana' => 'Lunes', 'hora_inicio' => $inicio, 'hora_fin' => $fin]);
    }
}
