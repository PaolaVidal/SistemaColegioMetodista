<?php

namespace App\Http\Controllers\Api\Administracion;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Deméritos de conducta. El administrador los gestiona para todos los estudiantes; el docente solo para los
 * estudiantes de sus secciones y solo edita o elimina los que él registró. Quién registra lo fija el servidor.
 */
class DemeritoController extends CrudController
{
    protected string $tabla = 'demeritos';

    /** Listado con los datos del estudiante, su sección actual y quién registró cada demérito. */
    public function index(Request $request)
    {
        $usuario = $request->user();
        $rol = app(ResourcePolicy::class)->rol($usuario);
        $esDocente = $rol === 'docente';
        $consulta = app(ResourcePolicy::class)->consulta($usuario, 'demeritos')
            ->join('estudiantes as e', 'e.id', '=', 'demeritos.id_estudiante')
            ->join('usuarios as u', 'u.id', '=', 'demeritos.registrado_por')
            ->leftJoin('roles as r', 'r.id', '=', 'u.id_rol')
            ->leftJoin('docente as d', 'd.id_usuario', '=', 'u.id');
        $this->unirSeccionActual($consulta, 'demeritos.id_estudiante');

        $filtros = (array) $request->query('filtros', []);
        foreach (['id_estudiante', 'estado'] as $campo) {
            if (isset($filtros[$campo]) && is_scalar($filtros[$campo])) {
                $consulta->where('demeritos.'.$campo, $campo === 'estado' ? filter_var($filtros[$campo], FILTER_VALIDATE_BOOL) : (int) $filtros[$campo]);
            }
        }

        $resultados = $consulta
            ->select('demeritos.*', 'e.nombres', 'e.apellidos', 'e.codigo_nie', 'actual.grado', 'actual.seccion',
                'r.nombre as rol_registro')
            ->selectRaw("coalesce(nullif(trim(concat_ws(' ', d.nombres, d.apellidos)), ''), u.nombre_usuario) as registrado_por_nombre")
            ->selectRaw('demeritos.registrado_por = ? as propio', [$usuario->id])
            ->orderByDesc('demeritos.created_at')->orderByDesc('demeritos.id')
            ->paginate(min(max((int) $request->query('por_pagina', 25), 1), 500));
        $resultados->getCollection()->transform(function ($fila) use ($rol, $esDocente) {
            $fila->puede_editar = $rol === 'administrador' || ($esDocente && (bool) $fila->propio);
            unset($fila->propio);

            return $fila;
        });

        return response()->json($resultados);
    }

    /** Estudiantes a los que el usuario puede asignar deméritos, con su grado y sección actuales. */
    public function estudiantes(Request $request)
    {
        $consulta = app(ResourcePolicy::class)->consulta($request->user(), 'estudiantes');
        $this->unirSeccionActual($consulta, 'estudiantes.id');

        return response()->json($consulta
            ->select('estudiantes.id', 'estudiantes.nombres', 'estudiantes.apellidos', 'estudiantes.codigo_nie',
                'actual.grado', 'actual.seccion', 'actual.id_seccion')
            ->orderBy('estudiantes.apellidos')->orderBy('estudiantes.nombres')
            ->get());
    }

    public function store(Request $request)
    {
        // Quién registra no se recibe del cliente: siempre es el usuario con sesión.
        $request->merge(['registrado_por' => $request->user()->id]);

        return parent::store($request);
    }

    public function destroy(int $registro)
    {
        $this->exigirPropio($registro);

        return parent::destroy($registro);
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        if ($actual !== null) {
            $this->exigirPropio((int) $actual->id);
        }
        if (array_key_exists('motivo', $datos) && trim((string) $datos['motivo']) === '') {
            throw ValidationException::withMessages(['motivo' => 'Escriba el motivo del demérito.']);
        }
    }

    protected function preparar(array $datos): array
    {
        if (request()->isMethod('post')) {
            $datos['registrado_por'] = request()->user()->id;
        } else {
            unset($datos['registrado_por']);
        }
        if (isset($datos['motivo'])) {
            $datos['motivo'] = trim($datos['motivo']);
        }

        return $datos;
    }

    /** El docente solo modifica o elimina los deméritos que él mismo registró. */
    private function exigirPropio(int $id): void
    {
        $usuario = request()->user();
        if (app(ResourcePolicy::class)->rol($usuario) !== 'docente') {
            return;
        }
        // Si está fuera de su alcance no se revela que existe: la operación responderá 404.
        $registradoPor = app(ResourcePolicy::class)->consulta($usuario, 'demeritos')->where('demeritos.id', $id)->value('registrado_por');
        abort_if($registradoPor !== null && (int) $registradoPor !== (int) $usuario->id, 403,
            'Solo puede modificar los deméritos que usted registró.');
    }

    /** Grado y sección de la matrícula vigente más reciente del estudiante (puede no tener). */
    private function unirSeccionActual(Builder $consulta, string $columnaEstudiante): void
    {
        $actual = DB::table('matriculas as m')
            ->join('ciclos as c', 'c.id', '=', 'm.id_ciclo')
            ->join('secciones as s', 's.id', '=', 'm.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->selectRaw('distinct on (m.id_estudiante) m.id_estudiante, g.nombre as grado, trim(s.nombre) as seccion, s.id as id_seccion')
            ->where('m.estado', true)
            ->orderBy('m.id_estudiante')->orderByDesc('c.activo')->orderByDesc('c.fecha_inicio');
        $consulta->leftJoinSub($actual, 'actual', 'actual.id_estudiante', '=', $columnaEstudiante);
    }
}
