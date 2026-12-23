<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\Reportes\LibretaCalificaciones;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// Libretas de calificaciones en Word (plantilla oficial) con nombre, NIE, notas por período, promedio
// final e inasistencias / llegadas tarde:
//   GET /reportes/libreta/{estudiante}?ciclo=        → la de un estudiante.
//   GET /reportes/libretas?ciclo=&grado=&seccion=    → las de toda la sección en un solo documento.
class LibretaController extends Controller
{
    private const TIPO = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    public function descargar(Request $request, int $estudiante, LibretaCalificaciones $libreta)
    {
        $politica = $this->autorizar($request);
        abort_unless($politica->visible($request->user(), 'estudiantes', $estudiante), 404, 'Estudiante no encontrado.');

        $datos = $request->validate(['ciclo' => ['nullable', 'integer', 'exists:ciclos,id']]);
        $ruta = $libreta->generar($estudiante, isset($datos['ciclo']) ? (int) $datos['ciclo'] : null);
        $alumno = $libreta->datos($estudiante)['estudiante'];
        $nombre = 'Libreta_'.Str::slug("{$alumno->apellidos} {$alumno->nombres}", '_').'.docx';

        return response()->download($ruta, $nombre, ['Content-Type' => self::TIPO])->deleteFileAfterSend();
    }

    public function seccion(Request $request, LibretaCalificaciones $libreta)
    {
        $politica = $this->autorizar($request);
        $datos = $request->validate([
            'ciclo' => ['nullable', 'integer', 'exists:ciclos,id'],
            'grado' => ['required', 'integer', 'exists:grados,id'],
            'seccion' => ['required', 'string', 'size:1'],
        ]);
        $ciclo = isset($datos['ciclo']) ? (int) $datos['ciclo']
            : (int) DB::table('ciclos')->orderByDesc('activo')->orderByDesc('fecha_inicio')->value('id');
        $seccion = DB::table('secciones')
            ->join('grados', 'grados.id', '=', 'secciones.id_grado')
            ->join('ciclos', 'ciclos.id', '=', 'secciones.id_ciclo')
            ->where('secciones.id_ciclo', $ciclo)
            ->where('secciones.id_grado', $datos['grado'])
            ->where('secciones.nombre', strtoupper($datos['seccion']))
            ->first(['secciones.id', 'secciones.nombre', 'grados.nombre as grado', 'ciclos.fecha_inicio']);
        abort_if($seccion === null, 404, 'La sección no existe en el ciclo elegido.');

        // Mismo orden que las boletas en pantalla: por nombre completo. El docente solo recibe a sus estudiantes.
        $usuario = $request->user();
        $estudiantes = DB::table('matriculas')
            ->join('estudiantes', 'estudiantes.id', '=', 'matriculas.id_estudiante')
            ->where('matriculas.id_seccion', $seccion->id)
            ->orderBy('estudiantes.nombres')->orderBy('estudiantes.apellidos')
            ->pluck('estudiantes.id')
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $politica->visible($usuario, 'estudiantes', $id))
            ->values()->all();
        abort_if($estudiantes === [], 404, 'La sección no tiene estudiantes matriculados.');

        $ruta = $libreta->generarVarias($estudiantes, $ciclo);
        $anio = substr((string) $seccion->fecha_inicio, 0, 4);
        $nombre = 'Libretas_'.Str::slug("{$seccion->grado} {$seccion->nombre} {$anio}", '_').'.docx';

        return response()->download($ruta, $nombre, ['Content-Type' => self::TIPO])->deleteFileAfterSend();
    }

    // Personal con lectura de notas y asistencia; estudiantes y familias consultan su portal.
    private function autorizar(Request $request): ResourcePolicy
    {
        $politica = app(ResourcePolicy::class);
        $usuario = $request->user();
        foreach (['calificaciones', 'asistencias'] as $tabla) {
            $politica->autorizar($usuario, $tabla, 'R');
        }
        abort_if(in_array($politica->rol($usuario), ['estudiante', 'responsable'], true), 403, 'No tiene permiso para esta operación.');

        return $politica;
    }
}
