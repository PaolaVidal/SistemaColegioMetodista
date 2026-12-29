<?php

// Cambia por una clave aleatoria la contraseña de toda cuenta que todavía use la de los datos de prueba,
// que es pública en el repositorio. Uso, en el servidor y desde la raíz del proyecto:
//   docker compose -f docker-compose.prod.yml exec -T backend php < despliegue/bloquear-claves-de-prueba.php

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

$cambiadas = 0;
$conservadas = [];
foreach (DB::table('usuarios')->orderBy('id')->get(['id', 'nombre_usuario', 'contrasena']) as $u) {
    if (! Hash::check('password123', $u->contrasena)) {
        $conservadas[] = $u->nombre_usuario;

        continue;
    }
    DB::table('usuarios')->where('id', $u->id)->update([
        'contrasena' => Hash::make(Str::random(40)),
        'version_sesion' => DB::raw('version_sesion + 1'),
    ]);
    $cambiadas++;
}
echo "Cuentas bloqueadas hasta asignarles una clave nueva: {$cambiadas}\n";
echo 'Cuentas que conservan su clave: '.(implode(', ', $conservadas) ?: 'ninguna')."\n";
