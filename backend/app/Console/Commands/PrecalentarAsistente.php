<?php

namespace App\Console\Commands;

use App\Models\Usuario;
use App\Policies\Api\ResourcePolicy;
use App\Services\Asistente\AsistenteService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;

class PrecalentarAsistente extends Command
{
    // Cada cuánto se renueva aunque el modelo siga cargado (otras preguntas pueden desplazar las instrucciones).
    private const MINUTOS_VIGENCIA = 10;

    private const CLAVE = 'asistente:precalentado';

    protected $signature = 'asistente:precalentar {--forzar : Precalentar aunque se haya hecho hace poco}';

    protected $description = 'Mantiene cargadas en el modelo local las instrucciones del asistente para cada rol';

    public function handle(AsistenteService $asistente, ResourcePolicy $politica): int
    {
        if (! $asistente->disponible()) {
            $this->warn('El modelo local todavía no está disponible.');

            return self::SUCCESS;
        }
        // Se programa cada minuto para reaccionar pronto a un reinicio de Ollama; si no hace falta, no hace nada.
        if (! $this->option('forzar') && Cache::has(self::CLAVE) && $asistente->cargado()) {
            return self::SUCCESS;
        }

        // Las instrucciones dependen solo del rol: basta un usuario activo de cada rol con acceso al asistente.
        $porRol = [];
        DB::table('usuarios')->where('activo', true)->orderBy('id')->select('id')->chunk(200, function ($usuarios) use (&$porRol, $politica) {
            foreach ($usuarios as $fila) {
                $usuario = Usuario::find($fila->id);
                $rol = $politica->rol($usuario);
                if (in_array($rol, AsistenteService::ROLES, true) && ! isset($porRol[$rol])) {
                    $porRol[$rol] = $usuario;
                }
            }

            return count($porRol) < count(AsistenteService::ROLES);
        });

        foreach ($porRol as $rol => $usuario) {
            $inicio = microtime(true);
            try {
                $asistente->precalentar($usuario);
                $this->info(sprintf('%s: listo en %.1f s', $rol, microtime(true) - $inicio));
            } catch (HttpException $e) {
                $this->warn("{$rol}: {$e->getMessage()}");

                return self::SUCCESS;
            }
        }
        Cache::put(self::CLAVE, true, now()->addMinutes(self::MINUTOS_VIGENCIA));

        return self::SUCCESS;
    }
}
