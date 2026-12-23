<?php

namespace App\Http\Controllers\Api\Administracion;

use App\Http\Controllers\Api\Support\CrudController;
use App\Policies\Api\ResourcePolicy;
use App\Support\Formatos;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DocenteController extends CrudController
{
    protected string $tabla = 'docente';

    // Los deméritos apuntan a su usuario: sin el docente no se sabría quién los registró.
    public function destroy(int $registro)
    {
        app(ResourcePolicy::class)->autorizar(request()->user(), $this->tabla, 'D');
        $tiene = DB::table('demeritos')->join('docente', 'docente.id_usuario', '=', 'demeritos.registrado_por')
            ->where('docente.id', $registro)->exists();
        abort_if($tiene, 409, 'El docente registró deméritos: puede desactivarlo, pero no eliminarlo.');

        return parent::destroy($registro);
    }

    protected function reglasAdicionales(): array
    {
        return [
            'dui' => [Formatos::DUI],
            'telefono' => [Formatos::TELEFONO],
            'nip' => [Formatos::NIP],
        ];
    }

    protected function mensajesValidacion(): array
    {
        return Formatos::mensajes(['dui' => 'dui', 'telefono' => 'telefono', 'nip' => 'nip']);
    }

    protected function validarNegocio(array $datos, ?object $actual): void
    {
        if (isset($datos['nip']) && DB::table('docente')->where('nip', strtoupper($datos['nip']))
            ->when($actual, fn ($q) => $q->where('id', '<>', $actual->id))->exists()) {
            throw ValidationException::withMessages(['nip' => 'Ya hay otro docente con ese NIP.']);
        }
    }

    protected function preparar(array $datos): array
    {
        return isset($datos['nip']) ? ['nip' => strtoupper($datos['nip'])] + $datos : $datos;
    }
}
