#!/bin/bash
# Asigna una contraseña a un usuario del sistema. La clave se escribe sin mostrarse en pantalla.
#   bash despliegue/cambiar-clave.sh admin1
set -euo pipefail
cd "$(dirname "$0")/.."
usuario=${1:?Indique el nombre de usuario, por ejemplo: admin1}
read -rsp "Nueva contraseña para $usuario (mínimo 12 caracteres): " clave; echo
read -rsp "Repítala: " otra; echo
[ "$clave" = "$otra" ] || { echo "Las contraseñas no coinciden."; exit 1; }
[ ${#clave} -ge 12 ] || { echo "Debe tener al menos 12 caracteres."; exit 1; }
printf '%s\n%s' "$usuario" "$clave" | docker compose -f docker-compose.prod.yml exec -T backend php -r '
require "vendor/autoload.php"; $app = require "bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
[$usuario, $clave] = explode("\n", stream_get_contents(STDIN), 2);
$n = Illuminate\Support\Facades\DB::table("usuarios")->whereRaw("lower(nombre_usuario) = ?", [mb_strtolower($usuario)])->update([
    "contrasena" => Illuminate\Support\Facades\Hash::make($clave),
    "version_sesion" => Illuminate\Support\Facades\DB::raw("version_sesion + 1"),
]);
echo $n ? "Contraseña actualizada.\n" : "No existe ese usuario.\n";'
