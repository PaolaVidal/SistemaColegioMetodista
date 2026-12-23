<?php

namespace App\Http\Controllers\Api\Academico;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use App\Services\RelevoDocenteService;
use App\Support\EntregasPlanificacion;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

// Planificaciones de clase. El documento adjunto se guarda en documentos_docentes
// (tipo "Planificación", del docente de la clase) y la planificación solo guarda su id.
// El docente solo ve y modifica las de sus propias clases (ResourcePolicy); el administrador, todas.
// Se usa multipart/form-data, por eso la actualización es POST /planificaciones/{id}.
class PlanificacionController extends Controller
{
    private const TABLA = 'planificaciones';

    private const TIPO_DOCUMENTO = 'Planificación';

    private const CARPETA = 'planificaciones';

    private const EXTENSIONES = 'pdf,doc,docx,odt,rtf,txt,xls,xlsx,ods,ppt,pptx,odp,jpg,jpeg,png';

    private const MAXIMO_KB = 10240;

    public function index(Request $request)
    {
        $consulta = $this->conDocumento(app(ResourcePolicy::class)->consulta($request->user(), self::TABLA));
        if ($request->filled('id_asignacion_curso')) {
            $consulta->where('planificaciones.id_asignacion_curso', (int) $request->query('id_asignacion_curso'));
        }

        return response()->json($consulta->orderByDesc('planificaciones.fecha_inicio')->orderByDesc('planificaciones.id')->get()
            ->map(fn ($p) => $this->presentar($p)));
    }

    // Un documento puede aplicarse a varias clases a la vez (`clases[]`): se guarda una sola vez en
    // documentos_docentes y se crea una planificación por clase que apunta a él.
    public function store(Request $request)
    {
        $politica = app(ResourcePolicy::class);
        $politica->autorizar($request->user(), self::TABLA, 'C');
        $datos = $this->validar($request, true);
        $clases = array_map('intval', $datos['clases']);
        foreach ($clases as $clase) {
            $politica->autorizarDestino($request->user(), self::TABLA, ['id_asignacion_curso' => $clase]);
        }
        $docentes = DB::table('asignaciones_cursos')->whereIn('id', $clases)->distinct()->pluck('id_docente');
        if ($docentes->count() !== 1) {
            throw ValidationException::withMessages(['clases' => 'Todas las clases elegidas deben ser del mismo docente.']);
        }
        $entrega = (int) $datos['entrega'];

        $campos = collect($datos)->except(['archivo', 'clases'])->all();
        $ruta = $this->almacenar($request->file('archivo'));
        try {
            $ids = DB::transaction(function () use ($campos, $clases, $docentes, $request, $ruta, $entrega) {
                $documento = DB::table('documentos_docentes')->insertGetId([
                    'id_docente' => $docentes->first(),
                    'tipo_documento' => self::TIPO_DOCUMENTO,
                    'nombre_archivo' => $this->nombreOriginal($request->file('archivo')),
                    'ruta_archivo' => $ruta,
                    'fecha_subida' => now(),
                ]);

                // Las fechas son las de la entrega en el nivel de cada clase.
                return array_map(fn ($clase) => DB::table(self::TABLA)->insertGetId($campos + $this->fechas($clase, $entrega) + [
                    'id_asignacion_curso' => $clase,
                    'id_documento_docente' => $documento,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]), $clases);
            });
        } catch (\Throwable $error) {
            Storage::disk('local')->delete($ruta);
            throw $error;
        }

        return response()->json(array_map(fn ($id) => $this->presentar($this->buscar($id)), $ids), 201);
    }

    public function update(Request $request, int $registro)
    {
        $politica = app(ResourcePolicy::class);
        $politica->autorizar($request->user(), self::TABLA, 'U');
        $actual = $this->buscarVisible($request, $registro);
        $datos = $this->validar($request, false);
        $politica->autorizarDestino($request->user(), self::TABLA, array_merge((array) $actual, $datos));

        if ($request->hasFile('archivo')) {
            $this->conservarHeredada($request, $registro);
        }

        $clase = (int) ($datos['id_asignacion_curso'] ?? $actual->id_asignacion_curso);
        $entrega = (int) ($datos['entrega'] ?? $actual->entrega);

        // El documento conserva a su autor aunque la clase cambie de docente; solo cambia si la planificación
        // se mueve a otra clase o se sube un archivo nuevo.
        $docente = $clase !== (int) $actual->id_asignacion_curso || $request->hasFile('archivo')
            ? $this->docenteDeClase($clase) : (int) $actual->id_docente_documento;
        $compartido = $this->usosDocumento((int) $actual->id_documento_docente) > 1;
        if ($compartido && ! $request->hasFile('archivo') && $docente !== (int) $actual->id_docente_documento) {
            throw ValidationException::withMessages([
                'id_asignacion_curso' => 'El documento lo comparten otras clases: solo puede moverse a una clase del mismo docente.',
            ]);
        }

        $rutaNueva = $request->hasFile('archivo') ? $this->almacenar($request->file('archivo')) : null;
        try {
            DB::transaction(function () use ($datos, $request, $registro, $actual, $rutaNueva, $docente, $compartido, $clase, $entrega) {
                $cambios = collect($datos)->except('archivo')->all() + $this->fechas($clase, $entrega);
                if ($rutaNueva && $compartido) {
                    // Las demás clases conservan el documento anterior; esta pasa a tener uno propio.
                    $cambios['id_documento_docente'] = DB::table('documentos_docentes')->insertGetId([
                        'id_docente' => $docente,
                        'tipo_documento' => self::TIPO_DOCUMENTO,
                        'nombre_archivo' => $this->nombreOriginal($request->file('archivo')),
                        'ruta_archivo' => $rutaNueva,
                        'fecha_subida' => now(),
                    ]);
                } else {
                    $documento = ['id_docente' => $docente];
                    if ($rutaNueva) {
                        $documento += [
                            'nombre_archivo' => $this->nombreOriginal($request->file('archivo')),
                            'ruta_archivo' => $rutaNueva,
                            'fecha_subida' => now(),
                        ];
                    }
                    DB::table('documentos_docentes')->where('id', $actual->id_documento_docente)->update($documento);
                }
                DB::table(self::TABLA)->where('id', $registro)->update($cambios + ['updated_at' => now()]);
            });
        } catch (\Throwable $error) {
            if ($rutaNueva) {
                Storage::disk('local')->delete($rutaNueva);
            }
            throw $error;
        }
        if ($rutaNueva && ! $compartido) {
            Storage::disk('local')->delete($actual->ruta_archivo);
        }

        return response()->json($this->presentar($this->buscar($registro)));
    }

    // Elimina la planificación; el documento y su archivo solo se borran si ninguna otra clase lo usa.
    public function destroy(Request $request, int $registro)
    {
        app(ResourcePolicy::class)->autorizar($request->user(), self::TABLA, 'D');
        $actual = $this->buscarVisible($request, $registro);
        $this->conservarHeredada($request, $registro);
        $sinUso = DB::transaction(function () use ($registro, $actual) {
            DB::table(self::TABLA)->where('id', $registro)->delete();
            if ($this->usosDocumento((int) $actual->id_documento_docente) > 0) {
                return false;
            }
            DB::table('documentos_docentes')->where('id', $actual->id_documento_docente)->delete();

            return true;
        });
        if ($sinUso) {
            Storage::disk('local')->delete($actual->ruta_archivo);
        }

        return response()->noContent();
    }

    public function descargar(Request $request, int $registro)
    {
        $actual = $this->buscarVisible($request, $registro);
        $disco = Storage::disk('local');
        abort_unless($disco->exists($actual->ruta_archivo), 404, 'El archivo ya no está disponible.');

        return $disco->download($actual->ruta_archivo, $actual->nombre_archivo, [
            'Content-Type' => $disco->mimeType($actual->ruta_archivo) ?: 'application/octet-stream',
        ]);
    }

    // El docente que recibe una clase no borra ni reemplaza los documentos de quien la impartió antes.
    private function conservarHeredada(Request $request, int $registro): void
    {
        abort_if(app(ResourcePolicy::class)->rol($request->user()) === 'docente'
            && app(RelevoDocenteService::class)->esHeredado(self::TABLA, $registro), 403,
            'La planificación es del docente anterior de esta clase y debe conservarse. Puede subir una nueva.');
    }

    private function validar(Request $request, bool $creacion): array
    {
        $requerido = $creacion ? 'required' : 'sometimes';

        // Al crear se eligen una o varias clases (`clases`); al editar, la clase de esa planificación.
        $clase = $creacion
            ? ['clases' => ['required', 'array', 'min:1'], 'clases.*' => ['integer', 'distinct', 'exists:asignaciones_cursos,id']]
            : ['id_asignacion_curso' => ['sometimes', 'integer', 'exists:asignaciones_cursos,id']];

        return $request->validate($clase + [
            'titulo' => [$requerido, 'string', 'max:150'],
            'descripcion' => ['sometimes', 'nullable', 'string', 'max:2000'],
            // Las fechas no se envían: son las de la entrega. Que la entrega exista en la clase se valida en fechas().
            'entrega' => [$requerido, 'integer', 'min:1'],
            'archivo' => [$creacion ? 'required' : 'sometimes', 'file', 'mimes:'.self::EXTENSIONES, 'max:'.self::MAXIMO_KB],
        ], [
            'clases.required' => 'Seleccione al menos una clase.',
            'archivo.required' => 'Adjunte el documento de la planificación.',
            'archivo.mimes' => 'Formato no permitido. Use PDF, Word, Excel, PowerPoint, OpenDocument, texto o imagen.',
            'archivo.max' => 'El archivo no puede superar 10 MB.',
            'archivo.uploaded' => 'No se pudo subir el archivo; verifique que no supere 10 MB.',
            'entrega.required' => 'Indique a qué entrega corresponde la planificación.',
        ]);
    }

    private function almacenar(UploadedFile $archivo): string
    {
        $extension = strtolower($archivo->getClientOriginalExtension() ?: $archivo->extension());

        return $archivo->storeAs(self::CARPETA, Str::uuid().'.'.$extension, 'local');
    }

    private function nombreOriginal(UploadedFile $archivo): string
    {
        return Str::limit($archivo->getClientOriginalName(), 250, '');
    }

    private function docenteDeClase(int $asignacion): int
    {
        return (int) DB::table('asignaciones_cursos')->where('id', $asignacion)->value('id_docente');
    }

    private function fechas(int $clase, int $entrega): array
    {
        $entregas = EntregasPlanificacion::deClase($clase);
        if (! isset($entregas[$entrega])) {
            throw ValidationException::withMessages([
                'entrega' => 'El grado de la clase tiene '.count($entregas).' entrega(s); elija una de ellas.',
            ]);
        }
        [$inicio, $fin] = $entregas[$entrega];

        return ['fecha_inicio' => $inicio, 'fecha_fin' => $fin];
    }

    private function usosDocumento(int $documento): int
    {
        return DB::table(self::TABLA)->where('id_documento_docente', $documento)->count();
    }

    // Agrega los datos del documento (documentos_docentes) a cada planificación y en cuántas clases se usa.
    private function conDocumento($consulta)
    {
        return $consulta
            ->join('documentos_docentes', 'documentos_docentes.id', '=', 'planificaciones.id_documento_docente')
            ->select('planificaciones.*', 'documentos_docentes.nombre_archivo', 'documentos_docentes.ruta_archivo',
                'documentos_docentes.fecha_subida', 'documentos_docentes.tipo_documento',
                'documentos_docentes.id_docente as id_docente_documento')
            ->selectRaw('(SELECT count(*) FROM planificaciones p2 WHERE p2.id_documento_docente = planificaciones.id_documento_docente) AS clases_documento');
    }

    private function buscar(int $id): object
    {
        return $this->conDocumento(DB::table(self::TABLA))->where('planificaciones.id', $id)->first();
    }

    private function buscarVisible(Request $request, int $registro): object
    {
        $actual = $this->conDocumento(app(ResourcePolicy::class)->consulta($request->user(), self::TABLA))
            ->where('planificaciones.id', $registro)->first();
        abort_if($actual === null, 404, 'Planificación no encontrada.');

        return $actual;
    }

    // La ruta interna no se expone; el tamaño se lee del archivo almacenado.
    private function presentar(object $planificacion): object
    {
        $disco = Storage::disk('local');
        $planificacion->tamano_bytes = $disco->exists($planificacion->ruta_archivo) ? $disco->size($planificacion->ruta_archivo) : null;
        $planificacion->clases_documento = (int) $planificacion->clases_documento;
        unset($planificacion->ruta_archivo, $planificacion->id_docente_documento);

        return $planificacion;
    }
}
