# Image unique pour PHP-FPM (site) et le worker (collecte, alertes).
FROM php:8.4-fpm-alpine

# GD (avec FreeType et JPEG) : images du résumé quotidien publié par le bot Discord
RUN apk add --no-cache postgresql-libs libpq icu-libs freetype libpng libjpeg-turbo \
 && apk add --no-cache --virtual .build $PHPIZE_DEPS postgresql-dev linux-headers freetype-dev libpng-dev libjpeg-turbo-dev \
 && docker-php-ext-configure gd --with-freetype --with-jpeg \
 && docker-php-ext-install -j"$(nproc)" pdo_pgsql pcntl opcache gd \
 && pecl install redis \
 && docker-php-ext-enable redis \
 && apk del .build \
 && rm -rf /tmp/pear

COPY docker/php/php.ini /usr/local/etc/php/conf.d/zz-radar.ini
COPY docker/php/fpm.conf /usr/local/etc/php-fpm.d/zz-radar.conf

WORKDIR /app
COPY --chown=www-data:www-data . /app
RUN rm -f /app/.env && mkdir -p /app/var/sessions && chown -R www-data:www-data /app/var

USER www-data
CMD ["php-fpm"]
