<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Traduction de l'interface.
 *
 * Le français est la langue source : les gabarits sont écrits en français, et chaque langue a un dictionnaire
 * lang/<code>.json { "exact": { "texte français": "traduction" }, "patterns": [["^regex$", "remplacement $1"]] }.
 * La page entière est traduite à la sortie (texte et attributs visibles) ; le navigateur applique le même dictionnaire
 * aux textes créés en JavaScript (public/assets/js/i18n.js). Un texte absent du dictionnaire reste en français.
 */
final class I18n
{
    /** Langues proposées, dans l'ordre du sélecteur. */
    public const LANGS = [
        'fr' => 'Français', 'en' => 'English', 'de' => 'Deutsch', 'es' => 'Español',
    ];
    // Ajouter une langue : une colonne dans lang/source.py, puis une ligne ici.

    /** Communautés OGame sans traduction dédiée : anglais. */
    private const FALLBACK = 'en';

    private static ?string $locale = null;
    private static array $dicts = [];

    /**
     * Écriture des nombres par langue : séparateur décimal, séparateur de milliers,
     * unités courtes (mille, million, milliard) et espace avant « % ».
     */
    public const NUMBERS = [
        'fr' => ['dec' => ',', 'thou' => "\u{202F}", 'k' => 'k', 'M' => 'M', 'G' => 'Md', 'pct' => "\u{202F}%"],
        'en' => ['dec' => '.', 'thou' => ',', 'k' => 'k', 'M' => 'M', 'G' => 'bn', 'pct' => '%'],
        'de' => ['dec' => ',', 'thou' => '.', 'k' => 'Tsd.', 'M' => 'Mio.', 'G' => 'Mrd.', 'pct' => "\u{202F}%"],
        'es' => ['dec' => ',', 'thou' => '.', 'k' => 'k', 'M' => 'M', 'G' => 'mil M', 'pct' => "\u{202F}%"],
    ];

    /** Format des nombres de la langue en cours (français hors requête web : tâches, e-mails sans langue). */
    public static function numbers(?string $lang = null): array
    {
        $lang ??= self::$locale ?? (PHP_SAPI === 'cli' ? 'fr' : self::locale());
        return self::NUMBERS[$lang] ?? self::NUMBERS['en'];
    }

    public static function setLocale(?string $lang): void
    {
        self::$locale = $lang !== null && isset(self::LANGS[$lang]) ? $lang : null;
    }

    /** Langue de la requête : ?lang= (mémorisé), cookie, en-tête Accept-Language, puis français. */
    public static function locale(?Request $req = null): string
    {
        if (self::$locale !== null) {
            return self::$locale;
        }
        $lang = null;
        $q = $req ? $req->get('lang') : ($_GET['lang'] ?? null);
        if (is_string($q) && isset(self::LANGS[$q])) {
            $lang = $q;
            if (PHP_SAPI !== 'cli' && !headers_sent()) {
                setcookie('rg_lang', $lang, ['expires' => time() + 365 * 86400, 'path' => '/', 'samesite' => 'Lax',
                    'secure' => str_starts_with(Config::appUrl(), 'https://')]);
            }
        }
        $cookie = $req ? ($req->cookies['rg_lang'] ?? null) : ($_COOKIE['rg_lang'] ?? null);
        if ($lang === null && is_string($cookie) && isset(self::LANGS[$cookie])) {
            $lang = $cookie;
        }
        if ($lang === null) {
            $header = $req ? (string) ($req->server['HTTP_ACCEPT_LANGUAGE'] ?? '') : (string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '');
            $lang = self::fromAcceptLanguage($header);
        }
        return self::$locale = $lang;
    }

    public static function fromAcceptLanguage(string $header): string
    {
        $best = null;
        $bestQ = -1.0;
        foreach (explode(',', $header) as $part) {
            $bits = explode(';', trim($part));
            $code = strtolower(substr(trim($bits[0]), 0, 2));
            $q = 1.0;
            if (isset($bits[1]) && preg_match('/q=([0-9.]+)/', $bits[1], $m)) {
                $q = (float) $m[1];
            }
            if ($code !== '' && $q > $bestQ) {
                $best = $code;
                $bestQ = $q;
            }
        }
        if ($best === null) {
            return Config::get('DEFAULT_LANG', 'fr') ?? 'fr';
        }
        return isset(self::LANGS[$best]) ? $best : self::FALLBACK;
    }

    /** Langue d'interface pour une communauté OGame (alertes, bot Discord). */
    public static function forCommunity(?string $community): string
    {
        $c = strtolower((string) $community);
        $map = ['us' => 'en', 'br' => 'pt', 'mx' => 'es', 'ar' => 'es'];
        $c = $map[$c] ?? $c;
        return isset(self::LANGS[$c]) ? $c : self::FALLBACK;
    }

    /** @return array{exact: array<string,string>, patterns: array<int, array{0:string,1:string}>} */
    public static function dict(string $lang): array
    {
        if ($lang === 'fr') {
            return ['exact' => [], 'patterns' => []];
        }
        if (!isset(self::$dicts[$lang])) {
            $file = dirname(__DIR__, 2) . '/lang/' . basename($lang) . '.json';
            $d = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
            self::$dicts[$lang] = [
                'exact' => is_array($d['exact'] ?? null) ? $d['exact'] : [],
                'patterns' => is_array($d['patterns'] ?? null) ? $d['patterns'] : [],
            ];
        }
        return self::$dicts[$lang];
    }

    /** Traduit un texte brut (sans HTML). */
    public static function t(string $text, ?string $lang = null): string
    {
        $lang ??= self::locale();
        if ($lang === 'fr' || $text === '') {
            return $text;
        }
        $trim = trim($text);
        if ($trim === '') {
            return $text;
        }
        $d = self::dict($lang);
        // Espaces insécables (avant « ? », « : »…) et retours à la ligne du gabarit : même entrée qu'une espace simple
        $out = $d['exact'][$trim] ?? $d['exact'][preg_replace('/[\s\x{00A0}\x{202F}]+/u', ' ', $trim) ?? $trim] ?? null;
        if ($out === null) {
            foreach ($d['patterns'] as [$re, $rep]) {
                $res = @preg_replace('/' . str_replace('/', '\/', $re) . '/u', $rep, $trim, 1, $n);
                if ($n > 0 && $res !== null) {
                    $out = self::translateCaptures($res, $lang);
                    break;
                }
            }
        }
        if ($out === null) {
            return $text;
        }
        // Conserver les espaces autour, qui séparent le texte des éléments voisins.
        preg_match('/^\s*/u', $text, $lead);
        preg_match('/\s*$/u', $text, $trail);
        return $lead[0] . $out . $trail[0];
    }

    /** Dans un remplacement, {{texte}} désigne un morceau à traduire lui aussi (ex. un libellé d'événement). */
    private static function translateCaptures(string $s, string $lang): string
    {
        return preg_replace_callback('/\{\{(.+?)\}\}/u', fn($m) => self::t($m[1], $lang), $s) ?? $s;
    }

    /** Traduit une page HTML : nœuds de texte et attributs visibles, hors script, style, pre, code et textarea. */
    public static function html(string $html, ?string $lang = null): string
    {
        $lang ??= self::locale();
        if ($lang === 'fr') {
            return $html;
        }
        $parts = preg_split('/(<[^>]*>)/u', $html, -1, PREG_SPLIT_DELIM_CAPTURE);
        if ($parts === false) {
            return $html;
        }
        $skip = null;
        foreach ($parts as $i => $p) {
            if ($p === '') {
                continue;
            }
            if ($p[0] === '<') {
                if ($skip !== null) {
                    if (preg_match('#^</' . $skip . '\b#i', $p)) {
                        $skip = null;
                    }
                    continue;
                }
                if (preg_match('#^<(script|style|pre|code|textarea)\b#i', $p, $m) && !str_ends_with($p, '/>')) {
                    $skip = strtolower($m[1]);
                } elseif (preg_match('#^<([a-z0-9]+)\b[^>]*\btranslate="no"#i', $p, $m) && !str_ends_with($p, '/>')) {
                    // Noms de joueurs, d'alliances, de planètes : jamais traduits (leur infobulle l'est).
                    $skip = strtolower($m[1]);
                    $parts[$i] = preg_replace_callback(
                        '/\b(title|aria-label)="([^"]*)"/u',
                        fn($m2) => $m2[1] . '="' . self::esc(self::t(self::unesc($m2[2]), $lang)) . '"',
                        $p
                    ) ?? $p;
                    continue;
                }
                $parts[$i] = preg_replace_callback(
                    '/\b(placeholder|title|aria-label|alt|data-confirm)="([^"]*)"/u',
                    fn($m) => $m[1] . '="' . self::esc(self::t(self::unesc($m[2]), $lang)) . '"',
                    $p
                ) ?? $p;
                continue;
            }
            if ($skip !== null || trim($p) === '') {
                continue;
            }
            $parts[$i] = self::esc(self::t(self::unesc($p), $lang));
        }
        return implode('', $parts);
    }

    private static function unesc(string $s): string
    {
        return html_entity_decode($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    }

    private static function esc(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8', false);
    }

    /** Dictionnaire servi au navigateur. */
    public static function js(string $lang): string
    {
        $d = self::dict($lang);
        return 'window.RG_I18N=' . json_encode(['lang' => $lang, 'exact' => (object) $d['exact'], 'patterns' => $d['patterns']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . ';';
    }
}
