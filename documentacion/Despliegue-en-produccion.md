# Despliegue en producción

El sistema corre en un VPS con Ubuntu y Docker, en `/opt/colegio`, con el dominio `metodista.tech`.

| Archivo | Para qué sirve |
|---|---|
| `docker-compose.prod.yml` | Servicios de producción. `docker-compose.yml` es solo para desarrollo. |
| `despliegue/Caddyfile` | Sitio web, HTTPS automático y paso de `/api` a Laravel. |
| `despliegue/env.produccion.example` | Plantilla del `.env` del servidor (dominio y claves). |
| `despliegue/preparar-servidor.sh` | Instala Docker, cortafuegos, respaldo diario, etc. |
| `despliegue/respaldo.sh` | Respaldo de base y archivos en `/var/backups/colegio` (14 días). |
| `despliegue/cambiar-clave.sh` | Asigna una contraseña a un usuario desde el servidor. |
| `despliegue/bloquear-claves-de-prueba.php` | Bloquea las cuentas que tengan la contraseña de los datos de prueba. |

El dominio se configura en un solo lugar: `DOMINIO`, en el `.env` del servidor. En desarrollo se sigue usando `localhost`.

## Instalación nueva

1. Apuntar los registros A y AAAA del dominio y de `www` al servidor.
2. Copiar el proyecto a `/opt/colegio` y ejecutar `bash despliegue/preparar-servidor.sh`.
3. Copiar `despliegue/env.produccion.example` como `.env` y completarlo.
4. `docker compose -f docker-compose.prod.yml up -d --build`
5. `docker compose -f docker-compose.prod.yml exec backend php artisan migrate --force`

No ejecute los seeders en producción: crean cuentas con una contraseña pública.

## Actualizar

Con el código nuevo ya copiado en `/opt/colegio`:

```bash
cd /opt/colegio
bash despliegue/respaldo.sh
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec backend php artisan migrate --force
```

## Restaurar un respaldo

```bash
cd /opt/colegio
docker compose -f docker-compose.prod.yml stop backend scheduler worker
docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -U cma_user -d ColegioMetodistaDB --clean --if-exists --no-owner < /var/backups/colegio/base-FECHA.dump
docker compose -f docker-compose.prod.yml start backend scheduler worker
docker compose -f docker-compose.prod.yml exec -T backend tar xzf - -C storage < /var/backups/colegio/archivos-FECHA.tar.gz
```

Los respaldos quedan en el mismo servidor; conviene descargar una copia con frecuencia.

## n8n y Mailpit

No están abiertos a Internet. Para verlos, abra un túnel y entre a `http://localhost:5679` (n8n) o `http://localhost:8026` (Mailpit):

```bash
ssh -L 5679:127.0.0.1:5678 -L 8026:127.0.0.1:8025 root@metodista.tech
```
