<?php

namespace App\Http\Controllers\Api\Administracion;

use App\Http\Controllers\Api\Support\CrudController;
use App\Services\CuentaNotificacionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class UsuarioController extends CrudController
{
    // Personas que pueden tener cuenta: tabla donde están y roles que les corresponden.
    private const PERSONAS = [
        'docente' => ['tabla' => 'docente', 'roles' => ['docente'], 'nombre' => 'docente'],
        'estudiante' => ['tabla' => 'estudiantes', 'roles' => ['estudiante'], 'nombre' => 'estudiante'],
        'responsable' => ['tabla' => 'responsables', 'roles' => ['encargado', 'responsable'], 'nombre' => 'responsable'],
    ];

    protected string $tabla = 'usuarios';

    /** Persona ya registrada a la que se le asigna la cuenta: ['tipo' => ..., 'id' => ...]. */
    private ?array $persona = null;

    /** Contraseña escrita en el formulario; se envía por correo al crear la cuenta. */
    private ?string $contrasena = null;

    public function store(Request $request)
    {
        $this->separarPersona($request);

        return parent::store($request);
    }

    public function update(Request $request, int $registro)
    {
        $this->separarPersona($request);

        return parent::update($request, $registro);
    }

    // `persona` no es una columna de usuarios: se valida aparte y se vincula después de guardar.
    private function separarPersona(Request $request): void
    {
        $this->persona = $request->validate([
            'persona' => ['sometimes', 'nullable', 'array:tipo,id'],
            'persona.tipo' => ['required_with:persona', 'in:'.implode(',', array_keys(self::PERSONAS))],
            'persona.id' => ['required_with:persona', 'integer'],
        ])['persona'] ?? null;
        $request->offsetUnset('persona');
    }

    protected function despuesDeGuardar(?object $anterior, ?object $nuevo): void
    {
        if ($nuevo === null) {
            return;
        }
        $persona = $this->persona ? $this->vincularPersona($nuevo) : null;
        if ($anterior === null) {
            app(CuentaNotificacionService::class)->registrar(
                $nuevo->id, $this->contrasena, $persona ? "{$persona->nombres} {$persona->apellidos}" : null
            );
        }
    }

    private function vincularPersona(object $nuevo): object
    {
        ['tabla' => $tabla, 'roles' => $roles, 'nombre' => $nombre] = self::PERSONAS[$this->persona['tipo']];
        $rechazar = fn (string $mensaje) => throw ValidationException::withMessages(['persona' => $mensaje]);

        $rol = DB::table('roles')->where('id', $nuevo->id_rol)->value('nombre');
        if (! in_array(mb_strtolower(trim((string) $rol)), $roles, true)) {
            $rechazar("El rol del usuario no corresponde a un {$nombre}.");
        }
        foreach (self::PERSONAS as $otra) {
            if (DB::table($otra['tabla'])->where('id_usuario', $nuevo->id)->exists()) {
                $rechazar('Este usuario ya está relacionado con una persona.');
            }
        }
        $persona = DB::table($tabla)->where('id', $this->persona['id'])->lockForUpdate()->first();
        if ($persona === null) {
            $rechazar("El {$nombre} elegido no existe.");
        }
        if ($persona->id_usuario !== null) {
            $rechazar("El {$nombre} elegido ya tiene una cuenta de usuario.");
        }

        $cambios = ['id_usuario' => $nuevo->id, 'updated_at' => now()];
        // El correo del estudiante y el de su cuenta son el mismo dato: queda el que se escribió aquí.
        if ($tabla === 'estudiantes') {
            $cambios['correo'] = $nuevo->correo;
        }
        DB::table($tabla)->where('id', $persona->id)->update($cambios);

        return $persona;
    }

    protected function reglasAdicionales(): array
    {
        return ['contrasena' => ['min:8'], 'correo' => ['email']];
    }

    protected function mensajesValidacion(): array
    {
        return [
            'contrasena.min' => 'La contraseña debe tener al menos 8 caracteres.',
            'correo.email' => 'Escriba un correo electrónico válido.',
        ];
    }

    public function destroy(int $registro)
    {
        abort_if($registro === (int) request()->user()->id, 422, 'No puede eliminar su propia cuenta.');

        return parent::destroy($registro);
    }

    // Evita que el administrador se quede fuera del sistema por accidente.
    private function protegerCuentaPropia(array $datos, ?object $actual): void
    {
        if ((int) $actual?->id !== (int) request()->user()->id) {
            return;
        }
        if (array_key_exists('activo', $datos) && ! $datos['activo']) {
            throw ValidationException::withMessages(['activo' => 'No puede desactivar su propia cuenta.']);
        }
        if (isset($datos['id_rol']) && (int) $datos['id_rol'] !== (int) $actual->id_rol) {
            throw ValidationException::withMessages(['id_rol' => 'No puede cambiar el rol de su propia cuenta.']);
        }
    }

    // El inicio de sesión no distingue mayúsculas: dos correos que solo difieren en eso serían el mismo.
    private function exigirCorreoUnico(array $datos, ?object $actual): void
    {
        if (blank($datos['correo'] ?? null)) {
            return;
        }
        $repetido = DB::table('usuarios')->whereRaw('lower(correo) = ?', [mb_strtolower(trim($datos['correo']))])
            ->when($actual, fn ($q) => $q->where('id', '!=', $actual->id))->exists();
        if ($repetido) {
            throw ValidationException::withMessages(['correo' => 'Ese correo ya pertenece a otra cuenta.']);
        }
    }

    // El nombre de usuario también sirve para iniciar sesión, por eso no puede repetirse.
    protected function validarNegocio(array $datos, ?object $actual): void
    {
        $this->protegerCuentaPropia($datos, $actual);
        $this->exigirCorreo($datos, $actual);
        $this->exigirCorreoUnico($datos, $actual);
        if (! isset($datos['nombre_usuario'])) {
            return;
        }
        // Con una arroba, el inicio de sesión lo buscaría como correo y la cuenta no podría entrar.
        if (str_contains($datos['nombre_usuario'], '@') && $datos['nombre_usuario'] !== $actual?->nombre_usuario) {
            throw ValidationException::withMessages(['nombre_usuario' => 'El nombre de usuario no puede llevar el símbolo @.']);
        }
        $repetido = DB::table('usuarios')
            ->whereRaw('lower(nombre_usuario) = ?', [mb_strtolower(trim($datos['nombre_usuario']))])
            ->when($actual, fn ($q) => $q->where('id', '!=', $actual->id))
            ->exists();
        if ($repetido) {
            throw ValidationException::withMessages(['nombre_usuario' => 'Ese nombre de usuario ya está en uso.']);
        }
    }

    // Solo los responsables pueden quedar sin correo.
    private function exigirCorreo(array $datos, ?object $actual): void
    {
        if ($actual && ! array_key_exists('correo', $datos) && ! array_key_exists('id_rol', $datos)) {
            return;
        }
        $correo = array_key_exists('correo', $datos) ? $datos['correo'] : $actual?->correo;
        $rol = DB::table('roles')->where('id', $datos['id_rol'] ?? $actual?->id_rol)->value('nombre');
        if (blank($correo) && ! in_array(mb_strtolower(trim((string) $rol)), ['encargado', 'responsable'], true)) {
            throw ValidationException::withMessages(['correo' => 'El correo es obligatorio para este rol.']);
        }
    }

    protected function preparar(array $datos): array
    {
        if (isset($datos['contrasena'])) {
            $this->contrasena = $datos['contrasena'];
            $datos['contrasena'] = Hash::make($datos['contrasena']);
        }

        return $datos;
    }

    protected function presentar(object $registro): object
    {
        unset($registro->contrasena, $registro->token_recuperacion, $registro->version_sesion);

        return $registro;
    }
}
