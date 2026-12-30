# Imagen de producción del backend: PHP-FPM con el código y las dependencias incluidos.
# El Dockerfile de backend/ sigue siendo el de desarrollo.
FROM php:8.2-fpm

WORKDIR /var/www/html

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl libicu-dev libpq-dev libzip-dev unzip libonig-dev libxml2-dev \
    && docker-php-ext-install pdo_pgsql pgsql bcmath intl zip opcache pcntl \
    && curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer \
    && rm -rf /var/lib/apt/lists/* \
    && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf "upload_max_filesize=10M\npost_max_size=12M\nmemory_limit=256M\nexpose_php=Off\n" > "$PHP_INI_DIR/conf.d/colegio.ini" \
    && printf "opcache.validate_timestamps=0\nopcache.max_accelerated_files=20000\nopcache.memory_consumption=128\n" > "$PHP_INI_DIR/conf.d/opcache-produccion.ini" \
    && printf "[www]\npm=dynamic\npm.max_children=16\npm.start_servers=4\npm.min_spare_servers=2\npm.max_spare_servers=6\npm.max_requests=500\n" > /usr/local/etc/php-fpm.d/zz-colegio.conf

COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-progress --no-scripts --no-autoloader

COPY . .
RUN chmod -R u+rwX,go+rX . && mkdir -p storage/app storage/logs storage/framework/cache/data storage/framework/sessions storage/framework/views bootstrap/cache \
    && composer dump-autoload --no-dev --optimize \
    && chown -R www-data:www-data storage bootstrap/cache

# Todo (web, tareas y correos) corre con el mismo usuario, para que compartan los archivos de storage.
USER www-data

CMD ["sh", "-c", "php artisan config:cache && php artisan route:cache && exec php-fpm"]
