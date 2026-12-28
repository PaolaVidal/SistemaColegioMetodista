<?php

namespace App\Http\Controllers\Api\Finanzas;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use App\Services\ContextoAuditoriaService;
use App\Services\CuentasCobroService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ArancelBaseController extends CrudController
{
    protected string $tabla = 'aranceles_base';

    private bool $reagendarCobros = false;

    // `reagendar_cobros` no es una columna: indica si la nueva fecha límite también se aplica a los cobros sin pagar.
    public function update(Request $request, int $registro)
    {
        $this->reagendarCobros = $request->boolean('reagendar_cobros');
        $request->offsetUnset('reagendar_cobros');

        return parent::update($request, $registro);
    }

    // Desactivar cancela los cobros sin pagar sin eliminarlos; activar los vuelve a cobrar.
    public function estado(Request $request, int $registro, CuentasCobroService $cobros)
    {
        app(ResourcePolicy::class)->autorizar($request->user(), $this->tabla, 'U');
        $activo = (bool) $request->validate(['activo' => ['required', 'boolean']])['activo'];

        return DB::transaction(function () use ($request, $registro, $activo, $cobros) {
            app(ContextoAuditoriaService::class)->establecer($request->user()->id, $activo ? 'Activó un arancel' : 'Desactivó un arancel');
            $arancel = DB::table('aranceles_base')->where('id', $registro)->lockForUpdate()->first();
            abort_if($arancel === null, 404, 'Registro no encontrado.');
            abort_if($arancel->protegido && ! $activo, 422, "El arancel {$arancel->nombre_concepto} es un arancel base del sistema y no se puede desactivar.");
            DB::table('aranceles_base')->where('id', $registro)->update(['activo' => $activo, 'updated_at' => now()]);
            $cuentas = $activo ? $cobros->restaurarCobros($registro) : $cobros->cancelarCobros($registro);

            return response()->json(['activo' => $activo, 'cobros' => $cuentas]);
        });
    }

    // Cobra el arancel a estudiantes con matrícula activa en su ciclo: todos, por grados, por secciones o elegidos.
    // Quien ya lo tiene no se cobra otra vez. Con `simular` responde lo que se crearía, sin guardar nada.
    public function asignar(Request $request, int $registro, CuentasCobroService $cobros)
    {
        app(ResourcePolicy::class)->autorizar($request->user(), 'cuentas_por_cobrar', 'C');
        $datos = $request->validate([
            'alcance' => ['required', 'in:todos,grados,secciones,estudiantes'],
            'ids' => ['required_unless:alcance,todos', 'array', 'max:5000'],
            'ids.*' => ['integer', 'distinct'],
            'desde' => ['nullable', 'date_format:Y-m'],
            'simular' => ['sometimes', 'boolean'],
        ], ['ids.required_unless' => 'Elija al menos un grado, sección o estudiante.']);

        return DB::transaction(function () use ($request, $registro, $datos, $cobros) {
            app(ContextoAuditoriaService::class)->establecer($request->user()->id, 'Asignó un arancel');
            // El bloqueo evita cobros dobles si dos personas asignan el mismo arancel a la vez.
            $arancel = DB::table('aranceles_base')->where('id', $registro)->lockForUpdate()->first();
            abort_if($arancel === null, 404, 'Registro no encontrado.');
            abort_unless($arancel->activo, 422, "El arancel {$arancel->nombre_concepto} está desactivado. Actívelo para asignarlo.");

            $columna = ['grados' => 's.id_grado', 'secciones' => 'm.id_seccion', 'estudiantes' => 'm.id_estudiante'][$datos['alcance']] ?? null;
            $estudiantes = DB::table('matriculas as m')
                ->join('secciones as s', 's.id', '=', 'm.id_seccion')
                ->join('estudiantes as e', 'e.id', '=', 'm.id_estudiante')
                ->where('m.id_ciclo', $arancel->id_ciclo)->where('m.estado', true)->where('e.activo', true)
                ->when($columna, fn ($q) => $q->whereIn($columna, $datos['ids']))
                ->orderBy('m.id_estudiante')->pluck('m.id_estudiante')->all();
            if (! $estudiantes) {
                throw ValidationException::withMessages(['ids' => 'No hay estudiantes con matrícula activa en lo que eligió.']);
            }

            return response()->json($cobros->asignar(
                $arancel, $estudiantes, $this->primerMes($arancel, $datos['desde'] ?? null, $cobros), (bool) ($datos['simular'] ?? false),
            ));
        });
    }

    // Mes desde el que se cobra un arancel mensual: el indicado o el actual, siempre dentro del ciclo.
    private function primerMes(object $arancel, ?string $desde, CuentasCobroService $cobros): Carbon
    {
        $ciclo = DB::table('ciclos')->where('id', $arancel->id_ciclo)->first();
        $inicio = Carbon::parse($ciclo->fecha_inicio)->startOfMonth();
        $fin = Carbon::parse($ciclo->fecha_fin)->startOfMonth();
        $mes = $desde ? Carbon::createFromFormat('!Y-m', $desde) : $cobros->hoy()->startOfMonth();
        if ($desde && ($mes->toDateString() < $inicio->toDateString() || $mes->toDateString() > $fin->toDateString())) {
            throw ValidationException::withMessages(['desde' => 'El mes debe estar dentro del ciclo del arancel.']);
        }

        return Carbon::parse(max($inicio->toDateString(), min($fin->toDateString(), $mes->toDateString())));
    }

    protected function reglasAdicionales(): array
    {
        return [
            'monto_estandar' => ['min:0'],
            'recargo_mora' => ['min:0'],
            'dia_vencimiento_mes' => ['min:1', 'max:31'],
            'tipo_cobro' => ['in:unico,mensual'],
            // Solo el sistema decide qué aranceles son base (Matrícula y Mensualidad).
            'protegido' => ['prohibited'],
            // Se cambia en /aranceles-base/{id}/estado, que también actualiza sus cobros.
            'activo' => ['prohibited'],
            'dias_plazo' => ['min:1', 'max:365'],
        ];
    }

    // Un concepto solo puede existir una vez por ciclo, sin importar mayúsculas, tildes o espacios.
    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $tipo = $datos['tipo_cobro'] ?? $actual?->tipo_cobro ?? 'unico';
        $fecha = array_key_exists('fecha_vencimiento', $datos) ? $datos['fecha_vencimiento'] : $actual?->fecha_vencimiento;
        if ($tipo === 'unico' && ! $fecha) {
            throw ValidationException::withMessages(['fecha_vencimiento' => 'Indique la fecha límite de pago del arancel.']);
        }
        $ciclo = (int) ($datos['id_ciclo'] ?? $actual?->id_ciclo);
        $concepto = (string) ($datos['nombre_concepto'] ?? $actual?->nombre_concepto);
        $clave = $this->claveConcepto($concepto);
        if ($actual && (int) $actual->id_ciclo === $ciclo && $this->claveConcepto($actual->nombre_concepto) === $clave) {
            return;
        }
        // Bloquear el ciclo evita que dos guardados simultáneos creen el mismo arancel.
        DB::table('ciclos')->where('id', $ciclo)->lockForUpdate()->first();
        $repetido = DB::table('aranceles_base')->where('id_ciclo', $ciclo)
            ->when($actual, fn ($q) => $q->where('id', '!=', $actual->id))
            ->pluck('nombre_concepto')
            ->first(fn ($nombre) => $this->claveConcepto($nombre) === $clave);
        if ($repetido !== null) {
            throw ValidationException::withMessages([
                'nombre_concepto' => 'Ya existe el arancel «'.trim($repetido).'» en ese ciclo. Edite el existente o use otro nombre.',
            ]);
        }
    }

    // Un arancel mensual vence cada mes en su día; la fecha límite es solo de los únicos.
    protected function preparar(array $datos): array
    {
        if (($datos['tipo_cobro'] ?? null) === 'mensual') {
            $datos['fecha_vencimiento'] = null;
        }

        return $datos;
    }

    private function claveConcepto(string $concepto): string
    {
        return Str::lower(Str::ascii(Str::squish($concepto)));
    }

    // Elimina el arancel con sus descuentos y cuentas por cobrar.
    // Con pagos registrados no se elimina: si un pago fue un error, primero debe eliminarse ese pago.
    public function destroy(int $registro)
    {
        app(ResourcePolicy::class)->autorizar(request()->user(), $this->tabla, 'D');
        $arancel = DB::table('aranceles_base')->where('id', $registro)->first();
        abort_if($arancel === null, 404, 'Registro no encontrado.');
        abort_if($arancel->protegido, 422, "El arancel {$arancel->nombre_concepto} es un arancel base del sistema y no se puede eliminar.");

        $pagos = DB::transaction(function () use ($registro) {
            // Bloquear las cuentas evita que entre un pago mientras se eliminan.
            $cuentas = DB::table('cuentas_por_cobrar')->where('id_arancel', $registro)->lockForUpdate()->pluck('id');
            $pagos = DB::table('pagos')->whereIn('id_cuenta_cobrar', $cuentas)->count();
            if ($pagos > 0) {
                return $pagos;
            }
            DB::table('cuentas_por_cobrar')->whereIn('id', $cuentas)->delete();
            DB::table('descuentos_alumnos')->where('id_arancel', $registro)->delete();
            DB::table('aranceles_base')->where('id', $registro)->delete();

            return 0;
        });
        if ($pagos > 0) {
            return response()->json([
                'message' => "No se puede eliminar el arancel «{$arancel->nombre_concepto}» porque tiene {$pagos} pago(s) registrado(s).",
                'pagos' => $pagos,
            ], 409);
        }

        return response()->noContent();
    }

    protected function mensajesValidacion(): array
    {
        return [
            'dia_vencimiento_mes.min' => 'El día de vencimiento debe estar entre 1 y 31.',
            'dia_vencimiento_mes.max' => 'El día de vencimiento debe estar entre 1 y 31.',
            'tipo_cobro.in' => 'El tipo de cobro debe ser único o mensual.',
        ];
    }

    // Si cambia el monto estándar, los descuentos se recalculan con su mismo porcentaje.
    // Las cuentas ya emitidas conservan el monto con el que se generaron.
    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($anterior && $nuevo && (float) $anterior->monto_estandar !== (float) $nuevo->monto_estandar) {
            // Lo explica el cambio de monto del arancel, que sí queda en la auditoría.
            app(ContextoAuditoriaService::class)->automatico(fn () => DB::table('descuentos_alumnos')->where('id_arancel', $nuevo->id)->update([
                'monto_fijo_ajustado' => DB::raw('round('.(float) $nuevo->monto_estandar.' * (1 - porcentaje_descuento / 100), 2)'),
                'updated_at' => now(),
            ]));
        }
        if ($this->reagendarCobros && $anterior && $nuevo?->fecha_vencimiento
            && $anterior->fecha_vencimiento !== $nuevo->fecha_vencimiento) {
            app(CuentasCobroService::class)->reagendarArancel($nuevo->id, $nuevo->fecha_vencimiento);
        }
    }
}
