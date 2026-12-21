<?php
declare(strict_types=1);

use Radar\Core\Config;
use Radar\Core\View;

define('RADAR_ROOT', dirname(__DIR__));

spl_autoload_register(static function (string $class): void {
    if (!str_starts_with($class, 'Radar\\')) {
        return;
    }
    $file = RADAR_ROOT . '/src/' . str_replace('\\', '/', substr($class, strlen('Radar\\'))) . '.php';
    if (is_file($file)) {
        require $file;
    }
});

require RADAR_ROOT . '/src/Core/helpers.php';

Config::load(RADAR_ROOT);
date_default_timezone_set('UTC');
mb_internal_encoding('UTF-8');
View::$dir = RADAR_ROOT . '/templates';

if (Config::get('APP_ENV', 'prod') !== 'dev') {
    ini_set('display_errors', '0');
}
error_reporting(E_ALL);
set_error_handler(static function (int $no, string $str, string $file, int $line): bool {
    if (!(error_reporting() & $no)) {
        return false;
    }
    throw new ErrorException($str, 0, $no, $file, $line);
});
