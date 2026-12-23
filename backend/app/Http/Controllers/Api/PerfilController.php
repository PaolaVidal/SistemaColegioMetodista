<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Usuario;
use App\Policies\Api\ResourcePolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

// Datos propios del usuario en sesión (solo lectura) y cambio de su contraseña.
class PerfilController extends Controller
{
    // GET /perfil: la cuenta y, según el rol, los datos de la persona, agrupados en secciones para mostrar.
    public function show(Request $request)
    {
        $usuario = $request->user();
        $rol = app(ResourcePolicy::class)->rol($usuario);
        [$persona, $secciones] = match ($rol) {
            'docente' => $this->docente($usuario->id),
            'estudiante' => $this->estudiante($usuario->id),
            'responsable' => $this->responsable($usuario->id),
            default => [null, []],
        };

        return response()->json([
            'nombre' => $persona ? trim("{$persona->nombres} {$persona->apellidos}") : null,
            'secciones' => [
                $this->seccion('Cuenta de acceso', [
                    'Nombre de usuario' => $usuario->nombre_usuario,
                    'Correo' => $usuario->correo,
                    'Rol' => DB::table('roles')->where('id', $usuario->id_rol)->value('nombre'),
                    'Cuenta creada' => $this->fecha($usuario->created_at),
                ]),
                ...$secciones,
            ],
        ]);
    }

    // PUT /perfil/contrasena
    public function cambiarContrasena(Request $request)
    {
        $datos = $request->validate([
            'contrasena_actual' => ['required', 'string'],
            'contrasena' => ['required', 'string', 'min:8', 'max:255', 'confirmed'],
        ], [
            'contrasena_actual.required' => 'Escriba su contraseña actual.',
            'contrasena.required' => 'Escriba la nueva contraseña.',
            'contrasena.min' => 'La nueva contraseña debe tener al menos 8 caracteres.',
            'contrasena.confirmed' => 'Las contraseñas nuevas no coinciden.',
        ]);

        $usuario = DB::transaction(function () use ($request, $datos) {
            $usuario = Usuario::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            if (! Hash::check($datos['contrasena_actual'], $usuario->contrasena)) {
                throw ValidationException::withMessages(['contrasena_actual' => 'La contraseña actual no es correcta.']);
            }
            if (Hash::check($datos['contrasena'], $usuario->contrasena)) {
                throw ValidationException::withMessages(['contrasena' => 'La nueva contraseña debe ser distinta de la actual.']);
            }
            // La base cierra las demás sesiones y tokens al cambiar la contraseña (usuarios_proteger_accesos).
            $usuario->update(['contrasena' => Hash::make($datos['contrasena'])]);

            return $usuario->fresh();
        });

        // Esta sesión sigue abierta: toma la nueva versión, igual que al iniciar sesión. AuthenticateSession
        // guarda al terminar el hash del usuario del guard, por eso también se actualiza allí.
        if ($request->hasSession()) {
            Auth::guard('web')->setUser($usuario);
            $request->session()->regenerate();
            $request->session()->put('version_sesion', $usuario->version_sesion);
            $request->session()->put('password_hash_web', $usuario->getAuthPassword());
        }

        return response()->noContent();
    }

    private function docente(int $usuario): array
    {
        $docente = DB::table('docente')->where('id_usuario', $usuario)->first();

        return [$docente, $docente ? [
            $this->seccion('Datos personales', [
                'Nombres' => $docente->nombres,
                'Apellidos' => $docente->apellidos,
                'DUI' => $docente->dui,
                'Teléfono' => $docente->telefono,
            ]),
            $this->seccion('Datos laborales', [
                'NIP' => $docente->nip,
                'Número ISSS' => $docente->numero_isss,
                'AFP (NUP)' => $docente->afp,
            ]),
        ] : []];
    }

    private function estudiante(int $usuario): array
    {
        $estudiante = DB::table('estudiantes')->where('id_usuario', $usuario)->first();
        if (! $estudiante) {
            return [null, []];
        }
        $ficha = DB::table('ficha_estudiante')->where('id_estudiante', $estudiante->id)->first();
        $matricula = DB::table('matriculas as m')
            ->join('ciclos as c', 'c.id', '=', 'm.id_ciclo')
            ->join('secciones as s', 's.id', '=', 'm.id_seccion')
            ->join('grados as g', 'g.id', '=', 's.id_grado')
            ->where('m.id_estudiante', $estudiante->id)->where('m.estado', true)
            ->orderByDesc('c.fecha_inicio')
            ->first(['g.nombre as grado', 's.nombre as seccion', 'c.fecha_inicio']);
        $responsables = DB::table('estudiante_responsable as er')
            ->join('responsables as r', 'r.id', '=', 'er.id_responsable')
            ->where('er.id_estudiante', $estudiante->id)->orderByDesc('er.es_contacto_principal')
            ->get(['r.nombres', 'r.apellidos', 'r.parentesco']);

        return [$estudiante, [
            $this->seccion('Datos personales', [
                'Nombres' => $estudiante->nombres,
                'Apellidos' => $estudiante->apellidos,
                'NIE' => $estudiante->codigo_nie,
                'Fecha de nacimiento' => $this->fecha($ficha?->fecha_nacimiento),
                'Residencia' => collect([$ficha?->residencia_estudiante, $ficha?->municipio, $ficha?->departamento])->filter()->implode(', '),
            ]),
            $this->seccion('Datos académicos', [
                'Grado y sección' => $matricula ? $matricula->grado.' — Sección '.trim($matricula->seccion) : null,
                'Año escolar' => $matricula ? substr((string) $matricula->fecha_inicio, 0, 4) : null,
                'Responsables' => $responsables->map(fn ($r) => "{$r->nombres} {$r->apellidos}".($r->parentesco ? " ({$r->parentesco})" : ''))->implode(', '),
            ]),
        ]];
    }

    private function responsable(int $usuario): array
    {
        $responsable = DB::table('responsables')->where('id_usuario', $usuario)->first();
        if (! $responsable) {
            return [null, []];
        }
        $hijos = DB::table('estudiante_responsable as er')
            ->join('estudiantes as e', 'e.id', '=', 'er.id_estudiante')
            ->where('er.id_responsable', $responsable->id)->orderBy('e.nombres')->get(['e.nombres', 'e.apellidos']);

        return [$responsable, [
            $this->seccion('Datos personales', [
                'Nombres' => $responsable->nombres,
                'Apellidos' => $responsable->apellidos,
                'DUI' => $responsable->dui,
                'Teléfono' => $responsable->telefono,
                'Correo de contacto' => $responsable->correo,
                'Parentesco' => $responsable->parentesco,
                'Estudiantes a su cargo' => $hijos->map(fn ($e) => "{$e->nombres} {$e->apellidos}")->implode(', '),
            ]),
        ]];
    }

    private function seccion(string $titulo, array $datos): array
    {
        return [
            'titulo' => $titulo,
            'datos' => collect($datos)->map(fn ($valor, $etiqueta) => ['etiqueta' => $etiqueta, 'valor' => $valor ?: null])->values(),
        ];
    }

    private function fecha(mixed $valor): ?string
    {
        return $valor ? Carbon::parse($valor)->format('d/m/Y') : null;
    }
}
