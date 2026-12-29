<?php

namespace App\Http\Controllers\Api\Comunicacion;

use App\Http\Controllers\Api\Support\CrudController;
use App\Support\HoraEscolar;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class AnuncioController extends CrudController
{
    /** Roles que pueden recibir un anuncio, en el orden en que se guardan. */
    public const ROLES = ['secretaria', 'docente', 'estudiante', 'responsable'];

    protected string $tabla = 'anuncios';

    // El autor es siempre quien publica; no se acepta el que envíe la solicitud.
    public function store(Request $request)
    {
        $request->merge([
            'autor_id' => $request->user()->id,
            'fecha_publicacion' => $request->input('fecha_publicacion') ?? HoraEscolar::ahora(),
        ]);

        return parent::store($request);
    }

    public function update(Request $request, int $registro)
    {
        $request->offsetUnset('autor_id');

        return parent::update($request, $registro);
    }

    protected function preparar(array $datos): array
    {
        if (! array_key_exists('destinatarios', $datos)) {
            return $datos;
        }
        $texto = mb_strtolower(trim((string) $datos['destinatarios']));
        if ($texto === 'todos') {
            return $datos;
        }
        $elegidos = array_values(array_unique(array_filter(array_map('trim', explode(',', $texto)))));
        $desconocidos = array_diff($elegidos, self::ROLES);
        if ($elegidos === [] || $desconocidos !== []) {
            throw ValidationException::withMessages([
                'destinatarios' => 'Elija a quién va dirigido el anuncio: todos o al menos uno de los roles.',
            ]);
        }
        $datos['destinatarios'] = count($elegidos) === count(self::ROLES)
            ? 'todos'
            : implode(',', array_values(array_intersect(self::ROLES, $elegidos)));

        return $datos;
    }
}
