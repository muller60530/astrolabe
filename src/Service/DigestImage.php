<?php
declare(strict_types=1);

namespace Radar\Service;

/**
 * Image du résumé quotidien publié sur Discord (1200 × 675, PNG).
 * Dessinée en double résolution puis réduite, pour des panneaux et un texte nets.
 *
 * Données : ['universe' => 'FR · Dawn', 'date' => '28/12', 'sections' => [
 *   ['kind' => 'rank', 'title' => 'Top points', 'color' => [70,212,131], 'rows' => [['name','tag','value','change'], …]],
 *   ['kind' => 'battle', 'title' => …, 'rows' => [['a' => 'X', 'd' => 'Y', 'value' => '2,83 Md']]],
 *   ['kind' => 'chips', 'title' => …, 'rows' => [['n' => '44', 'label' => 'inactifs'], …]] ]]
 */
class DigestImage
{
    protected const S = 2;            // facteur de suréchantillonnage
    protected const W = 1200, H = 675;
    protected \GdImage $im;
    protected string $fonts;
    protected int $h = self::H;

    public static function available(): bool
    {
        return function_exists('imagettftext') && function_exists('imagecreatefromjpeg');
    }

    protected string $lang = 'fr';

    protected function t(string $s): string
    {
        return \Radar\Core\I18n::t($s, $this->lang);
    }

    public function render(array $d): string
    {
        $this->lang = (string) ($d['lang'] ?? 'fr');
        $this->fonts = dirname(__DIR__, 2) . '/resources/fonts/';
        // Hauteur selon le contenu : une rubrique seule donne une image plus basse
        $this->h = self::H;
        if (count($d['sections']) === 1) {
            $this->h = min(self::H, 124 + $this->sectionHeight($d['sections'][0]) + 56);
        }
        $W = self::W * self::S;
        $H = $this->h * self::S;
        $im = imagecreatetruecolor($W, $H);
        $this->im = $im;
        imagealphablending($im, true);
        $bgFile = dirname(__DIR__, 2) . '/resources/img/digest-bg.jpg';
        $bg = is_file($bgFile) ? @imagecreatefromjpeg($bgFile) : false;
        if ($bg) {
            $sh = (int) round(imagesy($bg) * $H / (self::H * self::S));
            imagecopyresampled($im, $bg, 0, 0, 0, (int) ((imagesy($bg) - $sh) / 2), $W, $H, imagesx($bg), $sh);
        } else {
            imagefilledrectangle($im, 0, 0, $W, $H, $this->c([10, 16, 32]));
        }
        // Voile : sombre à gauche, plus léger à droite, et bas assombri
        for ($x = 0; $x < $W; $x += 4) {
            $a = (int) round(20 + 70 * ($x / $W));   // 20 = très sombre (alpha GD : 0 opaque, 127 transparent)
            imagefilledrectangle($im, $x, 0, $x + 3, $H, imagecolorallocatealpha($im, 4, 8, 18, min(127, $a)));
        }
        imagefilledrectangle($im, 0, 0, $W, $H, imagecolorallocatealpha($im, 6, 10, 22, 85));
        // Liseré dégradé en haut
        for ($x = 0; $x < $W; $x++) {
            $t = $x / $W;
            imageline($im, $x, 0, $x, 5 * self::S, $this->c([(int) (245 - 153 * $t), (int) (181 + 19 * $t), (int) (68 + 187 * $t)]));
        }

        $p = 44;   // marge (en points de l'image finale)
        // En-tête
        $this->text(13, 'ExtraBold', [245, 181, 68], $p, 52, mb_strtoupper($d['universe']), 2.2);
        $this->text(31, 'ExtraBold', [242, 245, 250], $p, 92, $d['title'] ?? 'Le résumé des dernières 24 h');
        $this->textRight(14, 'SemiBold', [160, 172, 192], self::W - $p, 52, $d['date'] ?? '');

        // Panneaux en deux colonnes, remplis de haut en bas (le plus court reçoit le suivant)
        $secs = $d['sections'];
        $colW = (self::W - 2 * $p - 18) / 2;
        $y = [124, 124];
        $full = count($secs) === 1;
        foreach ($secs as $s) {
            $h = $this->sectionHeight($s);
            $col = $y[0] <= $y[1] ? 0 : 1;
            $w = $full ? self::W - 2 * $p : $colW;
            $x = $p + ($full ? 0 : $col * ($colW + 18));
            if ($y[$col] + $h > $this->h - 44) {
                continue;   // plus de place : la rubrique reste dans le texte du message
            }
            $this->section($s, $x, $y[$col], $w, $h);
            $y[$col] += $h + 14;
            if ($full) {
                $y = [$y[$col], $y[$col]];
            }
        }
        $this->text(11.5, 'Medium', [140, 152, 172], $p, $this->h - 20, 'Radar Galactique · radargalactique.com');
        $this->textRight(11.5, 'Medium', [140, 152, 172], self::W - $p, $this->h - 20, $this->t('Données publiques du jeu · relevé horaire'));

        $out = imagecreatetruecolor(self::W, $this->h);
        imagecopyresampled($out, $im, 0, 0, 0, 0, self::W, $this->h, $W, $H);
        ob_start();
        imagepng($out, null, 6);
        return (string) ob_get_clean();
    }

    private function sectionHeight(array $s): int
    {
        $n = count($s['rows']);
        return match ($s['kind']) {
            'rank' => 48 + max(1, $n) * 30,
            'battle' => 48 + max(1, $n) * 46,
            default => 48 + 52,
        };
    }

    private function section(array $s, float $x, float $y, float $w, int $h): void
    {
        $col = $s['color'] ?? [92, 200, 255];
        $this->rrect($x, $y, $w, $h, 14, [12, 18, 34], 38);
        $this->rrect($x, $y, 5, $h, 3, $col, 0);
        $this->text(12.5, 'Bold', $col, $x + 20, $y + 30, mb_strtoupper($s['title']), 1.4);
        $ry = $y + 48;
        if ($s['kind'] === 'rank') {
            if (!$s['rows']) {
                $this->text(14, 'Medium', [150, 160, 180], $x + 20, $ry + 20, $this->t('Rien à signaler.'));
            }
            foreach ($s['rows'] as $i => $r) {
                $cy = $ry + $i * 30 + 15;
                // Pastille de rang : or, argent, bronze puis neutre
                $medal = [[245, 196, 70], [200, 208, 220], [214, 140, 82]][$i] ?? [52, 64, 90];
                $this->circle($x + 32, $cy, 11, $medal);
                $this->textCenter(11.5, 'Bold', $i < 3 ? [20, 24, 34] : [220, 226, 238], $x + 32, $cy + 4.5, (string) ($i + 1));
                $nx = $x + 54;
                if (!empty($r['tag'])) {
                    $nx = $this->text(14, 'Medium', [128, 142, 166], $nx, $cy + 5, '[' . $r['tag'] . '] ') ;
                }
                $vw = $this->width(15, 'Bold', $r['value']);
                $chg = $r['change'] ?? '';
                $cw = $chg !== '' ? $this->width(12, 'SemiBold', $chg) + 10 : 0;
                $maxName = $x + $w - 22 - $vw - $cw - 12 - $nx;
                $this->text(15, 'SemiBold', [236, 240, 248], $nx, $cy + 5, $this->fit($r['name'], 15, 'SemiBold', $maxName));
                $this->textRight(15, 'Bold', $col, $x + $w - 22 - $cw, $cy + 5, $r['value']);
                if ($chg !== '') {
                    $up = str_starts_with($chg, '▲');
                    $this->textRight(12, 'SemiBold', $up ? [110, 214, 150] : [240, 130, 130], $x + $w - 18, $cy + 4, $chg);
                }
            }
        } elseif ($s['kind'] === 'battle') {
            if (!$s['rows']) {
                $this->text(14, 'Medium', [150, 160, 180], $x + 20, $ry + 20, $this->t('Aucun gros combat repéré.'));
            }
            foreach ($s['rows'] as $i => $r) {
                $cy = $ry + $i * 46;
                $this->textRight(21, 'ExtraBold', $col, $x + $w - 22, $cy + 26, $r['value']);
                $vw = $this->width(21, 'ExtraBold', $r['value']);
                $line = $r['a'] ? $r['a'] . '  ' . $this->t('contre') . '  ' . $r['d'] : $r['d'];
                $this->text(15, 'SemiBold', [236, 240, 248], $x + 20, $cy + 20, $this->fit($line, 15, 'SemiBold', $w - 60 - $vw));
                $this->text(11.5, 'Medium', [140, 152, 172], $x + 20, $cy + 38, 'ressources détruites');
            }
        } else {
            $cx = $x + 20;
            foreach ($s['rows'] as $r) {
                $nw = $this->width(20, 'ExtraBold', $r['n']);
                $lw = $this->width(11.5, 'SemiBold', $r['label']);
                $bw = max($nw, $lw) + 26;
                if ($cx + $bw > $x + $w - 14) {
                    break;
                }
                $this->rrect($cx, $ry + 2, $bw, 46, 10, [24, 34, 58], 20);
                $this->textCenter(20, 'ExtraBold', [242, 245, 250], $cx + $bw / 2, $ry + 26, $r['n']);
                $this->textCenter(11.5, 'SemiBold', [150, 166, 192], $cx + $bw / 2, $ry + 42, $r['label']);
                $cx += $bw + 8;
            }
        }
    }

    // ------------------------------------------------------------ primitives (coordonnées de l'image finale)
    protected function c(array $rgb, int $alpha = 0): int
    {
        return imagecolorallocatealpha($this->im, $rgb[0], $rgb[1], $rgb[2], $alpha);
    }

    protected function font(string $w): string
    {
        return $this->fonts . ($w === 'ExtraBold' ? 'InterDisplay-ExtraBold.otf' : 'Inter-' . $w . '.otf');
    }

    /** Texte à gauche ; renvoie l'abscisse de fin. */
    protected function text(float $size, string $w, array $rgb, float $x, float $y, string $t, float $spacing = 0): float
    {
        $S = self::S;
        if ($spacing > 0) {
            foreach (mb_str_split($t) as $ch) {
                $b = imagettftext($this->im, $size * $S * 0.75, 0, (int) ($x * $S), (int) ($y * $S), $this->c($rgb), $this->font($w), $ch);
                $x = $b[2] / $S + $spacing;
            }
            return $x;
        }
        $b = imagettftext($this->im, $size * $S * 0.75, 0, (int) ($x * $S), (int) ($y * $S), $this->c($rgb), $this->font($w), $t);
        return $b[2] / $S;
    }

    protected function width(float $size, string $w, string $t): float
    {
        $b = imagettfbbox($size * self::S * 0.75, 0, $this->font($w), $t);
        return ($b[2] - $b[0]) / self::S;
    }

    protected function textRight(float $size, string $w, array $rgb, float $x, float $y, string $t): void
    {
        $this->text($size, $w, $rgb, $x - $this->width($size, $w, $t), $y, $t);
    }

    protected function textCenter(float $size, string $w, array $rgb, float $x, float $y, string $t): void
    {
        $this->text($size, $w, $rgb, $x - $this->width($size, $w, $t) / 2, $y, $t);
    }

    protected function fit(string $t, float $size, string $w, float $max): string
    {
        if ($this->width($size, $w, $t) <= $max) {
            return $t;
        }
        while (mb_strlen($t) > 1 && $this->width($size, $w, $t . '…') > $max) {
            $t = mb_substr($t, 0, -1);
        }
        return $t . '…';
    }

    protected function rrect(float $x, float $y, float $w, float $h, float $r, array $rgb, int $alpha): void
    {
        $S = self::S;
        [$x, $y, $w, $h, $r] = [(int) ($x * $S), (int) ($y * $S), (int) ($w * $S), (int) ($h * $S), (int) min($r * $S, $w * $S / 2, $h * $S / 2)];
        $c = $this->c($rgb, $alpha);
        imagefilledrectangle($this->im, $x + $r, $y, $x + $w - $r - 1, $y + $h - 1, $c);
        imagefilledrectangle($this->im, $x, $y + $r, $x + $r - 1, $y + $h - $r - 1, $c);
        imagefilledrectangle($this->im, $x + $w - $r, $y + $r, $x + $w - 1, $y + $h - $r - 1, $c);
        foreach ([[$x + $r, $y + $r, 180], [$x + $w - $r - 1, $y + $r, 270], [$x + $r, $y + $h - $r - 1, 90], [$x + $w - $r - 1, $y + $h - $r - 1, 0]] as [$cx, $cy, $start]) {
            imagefilledarc($this->im, $cx, $cy, 2 * $r, 2 * $r, $start, $start + 90, $c, IMG_ARC_PIE);
        }
    }

    protected function circle(float $x, float $y, float $r, array $rgb): void
    {
        imagefilledellipse($this->im, (int) ($x * self::S), (int) ($y * self::S), (int) (2 * $r * self::S), (int) (2 * $r * self::S), $this->c($rgb));
    }

    /** Petit radar du site. */
    protected function logo(float $x, float $y, float $r): void
    {
        $S = self::S;
        imagesetthickness($this->im, 3 * $S);
        $c = $this->c([245, 181, 68]);
        imageellipse($this->im, (int) ($x * $S), (int) ($y * $S), (int) (2 * $r * $S), (int) (2 * $r * $S), $c);
        imageellipse($this->im, (int) ($x * $S), (int) ($y * $S), (int) ($r * $S), (int) ($r * $S), $c);
        imageline($this->im, (int) ($x * $S), (int) (($y - $r) * $S), (int) ($x * $S), (int) (($y + $r) * $S), $c);
        imageline($this->im, (int) (($x - $r) * $S), (int) ($y * $S), (int) (($x + $r) * $S), (int) ($y * $S), $c);
        imagesetthickness($this->im, 1);
    }
}
