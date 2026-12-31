<?php

namespace Tests\Feature;

use App\Services\Reportes\LibretaCalificaciones;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use ZipArchive;

class LibretaCalificacionesTest extends SeguridadTestCase
{
    /** Texto de cada fila de la tabla cuyo encabezado empieza con $primera, celdas separadas por "|". */
    private function filas(string $xml, string $primera): array
    {
        $doc = new \DOMDocument;
        $doc->loadXML($xml);
        $xp = new \DOMXPath($doc);
        $xp->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        foreach ($xp->query('//w:tbl') as $tabla) {
            $filas = [];
            foreach ($xp->query('./w:tr', $tabla) as $tr) {
                $filas[] = implode('|', array_map(fn ($tc) => trim(implode('', array_map(fn ($t) => $t->textContent,
                    iterator_to_array($xp->query('.//w:t', $tc))))), iterator_to_array($xp->query('./w:tc', $tr))));
            }
            if (str_starts_with($filas[0], $primera.'|')) {
                return $filas;
            }
        }
        $this->fail("No se encontró la tabla {$primera}.");
    }

    private function documento(string $contenido): string
    {
        $ruta = tempnam(sys_get_temp_dir(), 'prueba');
        file_put_contents($ruta, $contenido);
        $zip = new ZipArchive;
        $zip->open($ruta);
        $xml = $zip->getFromName('word/document.xml');
        $zip->close();
        unlink($ruta);

        return $xml;
    }

    public function test_la_libreta_incluye_nombre_nie_notas_por_periodo_e_inasistencias(): void
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        DB::table('asignaturas')->where('id', $asignacion->id_asignatura)->update(['nombre' => 'Biblia']);
        // Período 1: dos evaluaciones ponderadas (8 × 60 + 6 × 40) / 100 = 7.2. Período 2: 9.
        DB::table('evaluaciones')->where('id', $grupo['evaluacion'])->update(['ponderacion' => 60]);
        $segunda = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $asignacion->id, 'nombre' => 'Tarea', 'ponderacion' => 40, 'periodo' => 1]);
        $otroPeriodo = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $asignacion->id, 'nombre' => 'Examen 2', 'ponderacion' => 100, 'periodo' => 2]);
        DB::table('calificaciones')->insert([
            ['id_evaluacion' => $grupo['evaluacion'], 'id_matricula' => $grupo['matricula'], 'nota' => 8],
            ['id_evaluacion' => $segunda, 'id_matricula' => $grupo['matricula'], 'nota' => 6],
            ['id_evaluacion' => $otroPeriodo, 'id_matricula' => $grupo['matricula'], 'nota' => 9],
        ]);
        // Marzo: ausente el 10 en dos clases (cuenta un día) y tarde el 11. Abril: un día presente.
        $base = ['id_matricula' => $grupo['matricula'], 'id_asignacion_curso' => $asignacion->id];
        $otraClase = DB::table('asignaciones_cursos')->insertGetId(['id_ciclo' => $asignacion->id_ciclo, 'id_seccion' => $asignacion->id_seccion,
            'id_docente' => $asignacion->id_docente, 'id_asignatura' => DB::table('asignaturas')->insertGetId(['nombre' => 'Otra', 'codigo' => 'O'.$asignacion->id])]);
        DB::table('asistencias')->insert([
            $base + ['fecha' => '2026-03-10', 'estado' => 'Ausente'],
            ['id_matricula' => $grupo['matricula'], 'id_asignacion_curso' => $otraClase, 'fecha' => '2026-03-10', 'estado' => 'Ausente'],
            $base + ['fecha' => '2026-03-11', 'estado' => 'Tardanza'],
            $base + ['fecha' => '2026-04-02', 'estado' => 'Presente'],
        ]);

        Sanctum::actingAs($this->usuario('Secretaría'));
        $respuesta = $this->get("/api/reportes/libreta/{$grupo['alumno']}")->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        $xml = $this->documento($respuesta->streamedContent());

        $this->assertStringContainsString('Alumno Prueba', $xml);
        $this->assertStringContainsString((string) $grupo['estudiante']->id, $xml);
        $notas = $this->filas($xml, 'MATERIA');
        $this->assertContains('Biblia|7.2|9.0|||', $notas);
        // Las materias sin notas y el promedio final quedan en blanco.
        $this->assertContains('Seminario|||||', $notas);
        $asistencia = $this->filas($xml, 'MES');
        // Ene, Feb: sin asistencia tomada (en blanco). Marzo: 1 ausencia, 1 tardanza. Abril: 0. Total.
        $this->assertSame('INASISTENCIA|||1|0||||||||1', $asistencia[1]);
        $this->assertSame('LLEGADASTARDE|||1|0||||||||1', $asistencia[2]);
    }

    public function test_el_promedio_final_se_llena_solo_con_todos_los_periodos_del_grado(): void
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        $seccion = DB::table('secciones')->find($asignacion->id_seccion);
        DB::table('periodos_grado')->insert(['id_ciclo' => $asignacion->id_ciclo, 'id_grado' => $seccion->id_grado, 'cantidad_periodos' => 2]);
        DB::table('asignaturas')->where('id', $asignacion->id_asignatura)->update(['nombre' => 'Biblia']);
        $segundo = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $asignacion->id, 'nombre' => 'Examen 2', 'ponderacion' => 100, 'periodo' => 2]);
        // Ortografía solo tiene el período 1: su promedio final queda en blanco.
        $ortografia = DB::table('asignaciones_cursos')->insertGetId(['id_ciclo' => $asignacion->id_ciclo, 'id_seccion' => $seccion->id,
            'id_docente' => $asignacion->id_docente, 'id_asignatura' => DB::table('asignaturas')->insertGetId(['nombre' => 'Ortografía', 'codigo' => 'R'.$asignacion->id])]);
        $soloUno = DB::table('evaluaciones')->insertGetId(['id_asignacion_curso' => $ortografia, 'nombre' => 'Dictado', 'ponderacion' => 100, 'periodo' => 1]);
        DB::table('calificaciones')->insert([
            ['id_evaluacion' => $grupo['evaluacion'], 'id_matricula' => $grupo['matricula'], 'nota' => 7.2],
            ['id_evaluacion' => $segundo, 'id_matricula' => $grupo['matricula'], 'nota' => 9],
            ['id_evaluacion' => $soloUno, 'id_matricula' => $grupo['matricula'], 'nota' => 6],
        ]);

        Sanctum::actingAs($this->usuario('Administrador'));
        $notas = $this->filas($this->documento($this->get("/api/reportes/libreta/{$grupo['alumno']}")->assertOk()->streamedContent()), 'MATERIA');

        $this->assertContains('Biblia|7.2|9.0|||8.1', $notas);
        $this->assertContains('Ortografía|6.0||||', $notas);
    }

    public function test_las_libretas_de_la_seccion_salen_en_un_solo_documento(): void
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        $seccion = DB::table('secciones')->find($asignacion->id_seccion);
        $companero = DB::table('estudiantes')->insertGetId(['codigo_nie' => 'C'.random_int(1000000, 9999999), 'nombres' => 'Beatriz', 'apellidos' => 'Compañera']);
        DB::table('matriculas')->insert(['id_estudiante' => $companero, 'id_ciclo' => $asignacion->id_ciclo, 'id_seccion' => $seccion->id]);
        $parametros = "ciclo={$asignacion->id_ciclo}&grado={$seccion->id_grado}&seccion=A";

        Sanctum::actingAs($grupo['docente']);
        $respuesta = $this->get("/api/reportes/libretas?{$parametros}")->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        $xml = $this->documento($respuesta->streamedContent());

        // Una libreta por estudiante, en orden alfabético, cada una con sus secciones de página.
        $this->assertSame(2, substr_count($xml, 'NOMBRE DEL ESTUDIANTE:'));
        $this->assertLessThan(strpos($xml, 'Beatriz Compañera'), strpos($xml, 'Alumno Prueba'));
        $this->assertSame(4, substr_count($xml, '<w:sectPr'));

        $this->getJson("/api/reportes/libretas?ciclo={$asignacion->id_ciclo}&grado={$seccion->id_grado}&seccion=Z")->assertNotFound();
        $this->getJson('/api/reportes/libretas')->assertUnprocessable();
        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson("/api/reportes/libretas?{$parametros}")->assertForbidden();
    }

    public function test_la_firma_del_coordinador_es_del_docente_encargado_del_grado(): void
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        $seccion = DB::table('secciones')->find($asignacion->id_seccion);
        $ruta = "/api/reportes/libreta/{$grupo['alumno']}?ciclo={$asignacion->id_ciclo}";

        // Sin encargado no se imprime el nombre de nadie, ni el que trae la plantilla.
        Sanctum::actingAs($this->usuario('Administrador'));
        $this->assertSame('', $this->firmante($this->documento($this->get($ruta)->assertOk()->streamedContent()))['nombre']);

        DB::table('docente')->where('id', $asignacion->id_docente)->update(['nombres' => 'María José', 'apellidos' => 'Peña Ávila']);
        DB::table('encargados_grado')->insert(['id_ciclo' => $asignacion->id_ciclo, 'id_grado' => $seccion->id_grado, 'id_docente' => $asignacion->id_docente]);
        $firmante = $this->firmante($this->documento($this->get($ruta)->assertOk()->streamedContent()));
        $this->assertSame('MARÍA JOSÉ PEÑA ÁVILA', $firmante['nombre']);

        // El formato es exactamente el de la plantilla.
        $this->assertSame($this->firmante($this->documento(file_get_contents(LibretaCalificaciones::plantilla())))['formato'], $firmante['formato']);

        // También en el documento de toda la sección.
        $xml = $this->documento($this->get("/api/reportes/libretas?ciclo={$asignacion->id_ciclo}&grado={$seccion->id_grado}&seccion=A")
            ->assertOk()->streamedContent());
        $this->assertSame(substr_count($xml, 'NOMBRE DEL ESTUDIANTE:'), substr_count($xml, 'MARÍA JOSÉ PEÑA ÁVILA'));
    }

    public function test_el_grado_la_seccion_y_el_anio_son_los_de_la_matricula_elegida(): void
    {
        $grupo = $this->grupo();
        $asignacion = DB::table('asignaciones_cursos')->find($grupo['asignacion']);
        $seccion = DB::table('secciones')->find($asignacion->id_seccion);
        $anio = substr(DB::table('ciclos')->where('id', $asignacion->id_ciclo)->value('fecha_inicio'), 0, 4);
        DB::table('grados')->where('id', $seccion->id_grado)->update(['nombre' => '3ro Básico']);
        // El mismo estudiante estuvo el año anterior en otro grado y otra sección.
        $anterior = DB::table('ciclos')->insertGetId(['fecha_inicio' => '2019-01-15', 'fecha_fin' => '2019-11-30', 'activo' => false]);
        $gradoAnterior = DB::table('grados')->insertGetId(['nombre' => 'Parvularia 5']);
        $seccionAnterior = DB::table('secciones')->insertGetId(['id_grado' => $gradoAnterior, 'id_ciclo' => $anterior, 'nombre' => 'C']);
        DB::table('matriculas')->insert(['id_estudiante' => $grupo['alumno'], 'id_ciclo' => $anterior, 'id_seccion' => $seccionAnterior]);

        Sanctum::actingAs($this->usuario('Administrador'));
        $portada = fn (int $ciclo) => $this->portada($this->documento($this->get("/api/reportes/libreta/{$grupo['alumno']}?ciclo={$ciclo}")->assertOk()->streamedContent()));
        $actual = $portada($asignacion->id_ciclo);
        $this->assertSame(['DE TERCER GRADO DE', 'EDUCACIÓN BÁSICA “A”', "AÑO {$anio}", "AÑO {$anio}"], $actual['textos']);
        $this->assertSame(['DE EDUCACIÓN', 'PARVULARIA 5 “C”', 'AÑO 2019', 'AÑO 2019'], $portada($anterior)['textos']);

        $plantilla = $this->portada($this->documento(file_get_contents(LibretaCalificaciones::plantilla())));
        $this->assertSame($plantilla['formato'], $actual['formato']);
        // El bachillerato conserva la redacción de la plantilla.
        $this->assertSame(array_slice($plantilla['textos'], 0, 2), LibretaCalificaciones::lineasDeGrado('1 Bachillerato', 'B'));
        $this->assertSame(['DE SEGUNDO AÑO DE', 'BACHILLERATO TÉCNICO “A”'], LibretaCalificaciones::lineasDeGrado('2do Bachillerato Técnico', 'A'));
        $this->assertSame(['DE KÍNDER', 'SECCIÓN “A”'], LibretaCalificaciones::lineasDeGrado('Kínder', 'A'));
    }

    /** Las dos líneas del grado y los años del documento, con su formato. */
    private function portada(string $xml): array
    {
        $doc = new \DOMDocument;
        $doc->loadXML($xml);
        $xp = new \DOMXPath($doc);
        $xp->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $titulo = '//w:p[normalize-space(.)="LIBRETA DE CALIFICACIONES"]/following-sibling::w:p';
        $parrafos = iterator_to_array($xp->query("{$titulo}[1] | {$titulo}[2] | //w:p[starts-with(normalize-space(.), 'AÑO ')]"), false);

        return [
            'textos' => array_map(fn ($p) => $p->textContent, $parrafos),
            'formato' => array_map(fn ($p) => array_map(fn ($n) => $doc->saveXML($n), iterator_to_array($xp->query('./w:pPr | .//w:rPr', $p))), $parrafos),
        ];
    }

    /** Nombre y formato (propiedades del párrafo y del texto) sobre el rótulo COORDINADOR. */
    private function firmante(string $xml): array
    {
        $doc = new \DOMDocument;
        $doc->loadXML($xml);
        $xp = new \DOMXPath($doc);
        $xp->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $parrafo = $xp->query('//w:p[normalize-space(.)="COORDINADOR"]/preceding-sibling::w:p[1]')->item(0);

        return [
            'nombre' => $parrafo->textContent,
            'formato' => array_map(fn ($n) => $doc->saveXML($n), iterator_to_array($xp->query('./w:pPr | .//w:rPr', $parrafo))),
        ];
    }

    public function test_solo_personal_autorizado_descarga_libretas(): void
    {
        $grupo = $this->grupo();
        $ajeno = DB::table('estudiantes')->insertGetId(['codigo_nie' => 'L'.random_int(1000000, 9999999), 'nombres' => 'Otro', 'apellidos' => 'Ajeno']);

        Sanctum::actingAs($grupo['docente']);
        $this->get("/api/reportes/libreta/{$grupo['alumno']}")->assertOk();
        $this->getJson("/api/reportes/libreta/{$ajeno}")->assertNotFound();

        Sanctum::actingAs($grupo['estudiante']);
        $this->getJson("/api/reportes/libreta/{$grupo['alumno']}")->assertForbidden();
    }
}
