<?php

namespace App\Http\Controllers\Api\Comunicacion;

use App\Http\Controllers\Controller;
use App\Policies\Api\ResourcePolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// Los docentes confirman que están enterados de un anuncio y el administrador ve quiénes lo hicieron.
class AnuncioEnteradoController extends Controller
{
    public function __construct(private ResourcePolicy $politica) {}

    /** Anuncios que el usuario actual ya marcó como enterado. */
    public function mios(Request $request)
    {
        $this->politica->autorizar($request->user(), 'anuncios', 'R');

        return response()->json(DB::table('anuncio_enterados')->where('id_usuario', $request->user()->id)
            ->pluck('enterado_en', 'id_anuncio'));
    }

    public function marcar(Request $request, int $registro)
    {
        $usuario = $request->user();
        abort_unless($this->politica->rol($usuario) === 'docente', 403, 'Solo los docentes confirman que están enterados de un anuncio.');
        abort_unless($this->politica->visible($usuario, 'anuncios', $registro), 404, 'Anuncio no encontrado.');
        $publicado = DB::table('anuncios')->where('id', $registro)->where('fecha_publicacion', '<=', now())->exists();
        abort_unless($publicado, 422, 'El anuncio aún no se ha publicado.');

        DB::table('anuncio_enterados')->insertOrIgnore(['id_anuncio' => $registro, 'id_usuario' => $usuario->id, 'enterado_en' => now()]);

        return response()->json(['enterado_en' => DB::table('anuncio_enterados')
            ->where(['id_anuncio' => $registro, 'id_usuario' => $usuario->id])->value('enterado_en')]);
    }

    /** Resumen para la lista del administrador: enterados por anuncio y total de docentes que deben leerlo. */
    public function resumen(Request $request)
    {
        $this->soloAdministrador($request);
        $total = $this->docentes()->count();
        $enterados = DB::table('anuncio_enterados')->joinSub($this->docentes(), 'd', 'd.id_usuario', '=', 'anuncio_enterados.id_usuario')
            ->groupBy('id_anuncio')->selectRaw('id_anuncio, count(*) as cantidad')->pluck('cantidad', 'id_anuncio');
        $anuncios = DB::table('anuncios')->select('id', 'destinatarios')->get()
            ->filter(fn ($a) => $this->llegaADocentes($a->destinatarios))
            ->mapWithKeys(fn ($a) => [$a->id => ['enterados' => (int) ($enterados[$a->id] ?? 0), 'total' => $total]]);

        return response()->json($anuncios);
    }

    /** Detalle: cada docente activo con la fecha en que confirmó, o sin confirmar. */
    public function detalle(Request $request, int $registro)
    {
        $this->soloAdministrador($request);
        $anuncio = DB::table('anuncios')->where('id', $registro)->first();
        abort_if($anuncio === null, 404, 'Anuncio no encontrado.');
        if (! $this->llegaADocentes($anuncio->destinatarios)) {
            return response()->json(['aplica' => false, 'docentes' => []]);
        }
        $docentes = $this->docentes()
            ->leftJoin('anuncio_enterados as e', fn ($j) => $j->on('e.id_usuario', '=', 'docente.id_usuario')->where('e.id_anuncio', $registro))
            ->addSelect('docente.id', 'docente.nombres', 'docente.apellidos', 'e.enterado_en')
            ->orderByRaw('e.enterado_en is null')->orderBy('e.enterado_en')->orderBy('docente.nombres')->get();

        return response()->json(['aplica' => true, 'docentes' => $docentes]);
    }

    private function soloAdministrador(Request $request): void
    {
        abort_unless($this->politica->rol($request->user()) === 'administrador', 403, 'Solo el administrador ve quiénes están enterados.');
    }

    private function llegaADocentes(?string $destinatarios): bool
    {
        $destinos = $destinatarios ?: 'todos';

        return $destinos === 'todos' || in_array('docente', explode(',', $destinos), true);
    }

    /** Docentes activos con una cuenta activa: son quienes pueden confirmar. */
    private function docentes()
    {
        return DB::table('docente')->join('usuarios', 'usuarios.id', '=', 'docente.id_usuario')
            ->where('docente.activo', true)->where('usuarios.activo', true)->select('docente.id_usuario');
    }
}
