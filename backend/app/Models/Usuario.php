<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\HasApiTokens;

class Usuario extends Authenticatable
{
    use HasApiTokens, Notifiable;

    protected $table = 'usuarios';

    protected $fillable = [
        'id_rol',
        'nombre_usuario',
        'correo',
        'contrasena',
        'token_recuperacion',
        'ultimo_login',
        'activo',
    ];

    protected $hidden = [
        'version_sesion',
        'contrasena',
        'token_recuperacion',
    ];

    protected $casts = [
        'version_sesion' => 'integer',
        'ultimo_login' => 'datetime',
        'activo' => 'boolean',
    ];

    public function getAuthPassword(): string
    {
        return $this->contrasena;
    }

    public function getEmailForPasswordReset(): string
    {
        return (string) $this->correo;
    }

    /** Razón por la que la cuenta no puede usar el sistema, o null si puede ingresar. */
    public function motivoSinAcceso(): ?string
    {
        if (! $this->activo) {
            return 'Su cuenta de usuario está desactivada. Comuníquese con la administración del colegio para reactivarla.';
        }
        $docenteInactivo = DB::table('docente')->where('id_usuario', $this->id)->where('activo', false)->exists();

        return $docenteInactivo
            ? 'No puede ingresar porque su perfil de docente está inactivo. Comuníquese con la administración del colegio para reactivarlo.'
            : null;
    }
}
