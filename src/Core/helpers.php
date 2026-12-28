<?php
declare(strict_types=1);

use Radar\Core\Config;
use Radar\Core\Csrf;

/** Échappement HTML. */
function e(mixed $v): string
{
    return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Nombre dans l'écriture de la langue affichée : 18 452 310 (fr), 18,452,310 (en), 18.452.310 (de, es). */
function nf(int|float|string|null $n, int $dec = 0): string
{
    if ($n === null || $n === '') {
        return '—';
    }
    $f = \Radar\Core\I18n::numbers();
    return number_format((float) $n, $dec, $f['dec'], $f['thou']);
}

/** Pourcentage : « 12,5 % » (fr), « 12.5% » (en). */
function pct(int|float|string|null $n, int $dec = 0): string
{
    if ($n === null || $n === '') {
        return '—';
    }
    return nf($n, $dec) . \Radar\Core\I18n::numbers()['pct'];
}

/** Nombre signé : +124 880 / −80. */
function nfs(int|float|string|null $n): string
{
    if ($n === null || $n === '') {
        return '—';
    }
    $n = (float) $n;
    return ($n > 0 ? '+' : ($n < 0 ? '−' : '')) . nf(abs($n));
}

/** Format court : 1,58 M, 940 k (fr) · 1.58 M, 2.83 bn (en) · 1,58 Mio., 2,83 Mrd. (de). */
function short(int|float|string|null $n): string
{
    if ($n === null) {
        return '—';
    }
    $n = (float) $n;
    $a = abs($n);
    $sign = $n < 0 ? '−' : '';
    $u = \Radar\Core\I18n::numbers();
    if ($a >= 1e9) {
        return $sign . nf($a / 1e9, 2) . "\u{00A0}" . $u['G'];
    }
    if ($a >= 1e6) {
        return $sign . nf($a / 1e6, 2) . "\u{00A0}" . $u['M'];
    }
    if ($a >= 1e4) {
        return $sign . nf($a / 1e3, 0) . "\u{00A0}" . $u['k'];
    }
    return $sign . nf($a);
}

/** Durée relative en français. */
function ago(string|int|null $date): string
{
    if ($date === null || $date === '') {
        return '—';
    }
    $ts = is_int($date) ? $date : strtotime($date . (str_contains((string) $date, '+') || str_ends_with((string) $date, 'Z') ? '' : ' UTC'));
    $d = time() - $ts;
    if ($d < 60) {
        return 'à l\'instant';
    }
    if ($d < 3600) {
        return 'il y a ' . intdiv($d, 60) . ' min';
    }
    if ($d < 86400) {
        return 'il y a ' . intdiv($d, 3600) . ' h';
    }
    return 'il y a ' . intdiv($d, 86400) . ' j';
}

/** Date courte en heure de Paris. */
function dt(?string $date, string $format = 'd/m/Y H:i'): string
{
    if (!$date) {
        return '—';
    }
    $d = new DateTimeImmutable($date, new DateTimeZone('UTC'));
    return $d->setTimezone(new DateTimeZone(Config::get('DISPLAY_TZ', 'Europe/Paris')))->format($format);
}

function url(string $path = '/', array $query = []): string
{
    return $path . ($query ? '?' . http_build_query($query) : '');
}

function csrf_field(): string
{
    return '<input type="hidden" name="_csrf" value="' . e(Csrf::token()) . '">';
}

function asset(string $path): string
{
    $file = dirname(__DIR__, 2) . '/public/assets/' . $path;
    $v = is_file($file) ? substr(md5((string) filemtime($file)), 0, 8) : '0';
    return '/assets/' . $path . '?v=' . $v;
}

/** Libellés des statuts OGame. */
function status_label(?string $s): array
{
    $s = (string) $s;
    if (str_contains($s, 'b')) {
        return ['Banni', 'bad'];
    }
    if (str_contains($s, 'v')) {
        return ['Vacances', 'warn'];
    }
    if (str_contains($s, 'I')) {
        return ['Inactif +28 j', 'muted'];
    }
    if (str_contains($s, 'i')) {
        return ['Inactif', 'muted'];
    }
    if (str_contains($s, 'o')) {
        return ['Hors-la-loi', 'bad'];
    }
    return ['Actif', 'good'];
}

/** Âge court d'une date passée : « 12 j », « 3 mois », « 2 ans ». */
function age(?string $ts): string
{
    if (!$ts) {
        return '';
    }
    $d = max(0, (int) floor((time() - strtotime($ts)) / 86400));
    if ($d < 60) {
        return $d . ' j';
    }
    if ($d < 730) {
        return (int) floor($d / 30.4) . ' mois';
    }
    return (int) floor($d / 365.25) . ' ans';
}

/** Adresse lisible d'un univers (« /fr/dawn »), suivie de $path. */
function ub(array|int $u, string $path = ''): string
{
    return \Radar\Repo\Universes::base($u) . $path;
}

/**
 * Coordonnées cliquables : ouvrent la vue galaxie sur ce système, la position mise en évidence,
 * et (si on le donne) le joueur repéré dans les systèmes voisins.
 */
function coords_link(array|int $u, int $g, int $s, int $p, ?string $player = null, string $extra = ''): string
{
    $href = ub($u, '/galaxie/' . $g . '/' . $s) . ($player !== null && $player !== '' ? '?repere=' . rawurlencode($player) : '') . '#p=' . $s . '-' . $p;
    return '<a class="coords-link" href="' . e($href) . '" title="Voir dans la galaxie">' . $g . ':' . $s . ':' . $p . $extra . '</a>';
}
