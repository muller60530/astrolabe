<?php
declare(strict_types=1);

namespace Radar\Service;

/**
 * Top et flop du jour d'une alliance, en image à partager (Discord, forum) : pour chaque classement (général,
 * économie, recherche, militaire), les trois membres qui ont le plus gagné et les trois qui ont le plus perdu en 24 h.
 *
 * Données : ['lang' => 'fr', 'tag' => 'ABC', 'name' => 'Alliance', 'universe' => 'FR · Dawn', 'date' => '02/01/2027 18:00',
 *   'cats' => [['label' => 'Général', 'top' => [['name' => …, 'delta' => 123, 'pct' => 1.2], …], 'flop' => […]], …]]
 */
final class TopFlopCard extends DigestImage
{
    private const GOLD = [245, 181, 68], GOOD = [110, 214, 150], BAD = [240, 130, 130], INK = [242, 245, 250], MUTED = [150, 162, 182];

    public function render(array $d): string
    {
        $this->lang = (string) ($d['lang'] ?? 'fr');
        \Radar\Core\I18n::setLocale($this->lang);
        try {
            return $this->draw($d);
        } finally {
            \Radar\Core\I18n::setLocale(null);
        }
    }

    private function draw(array $d): string
    {
        $this->fonts = dirname(__DIR__, 2) . '/resources/fonts/';
        $cats = array_values(array_filter($d['cats'] ?? [], fn ($c) => !empty($c['top']) || !empty($c['flop'])));
        $cats = array_slice($cats, 0, 4);
        $rows = (int) ceil(max(1, count($cats)) / 2);
        $panelH = 300;
        $this->h = 150 + $rows * ($panelH + 18) + 40;
        $W = self::W * self::S;
        $H = $this->h * self::S;
        $this->im = imagecreatetruecolor($W, $H);
        $im = $this->im;
        imagealphablending($im, true);
        imagefilledrectangle($im, 0, 0, $W, $H, $this->c([9, 14, 26]));
        for ($y = 0; $y < $H; $y += 3) {
            $t = $y / $H;
            imagefilledrectangle($im, 0, $y, $W, $y + 2, $this->c([(int) (14 + 8 * $t), (int) (22 + 6 * $t), (int) (40 + 12 * $t)]));
        }
        for ($x = 0; $x < $W; $x++) {
            $t = $x / $W;
            imageline($im, $x, 0, $x, 5 * self::S, $this->c([(int) (245 - 153 * $t), (int) (181 + 19 * $t), (int) (68 + 187 * $t)]));
        }
        $p = 44;
        $this->logo($p + 14, 62, 14);
        $this->text(13, 'ExtraBold', self::GOLD, $p + 40, 56, mb_strtoupper((string) ($d['universe'] ?? '')), 2.2);
        $this->text(30, 'ExtraBold', self::INK, $p + 40, 96, '[' . ($d['tag'] ?? '') . '] ' . $this->t('Top et flop du jour'));
        $this->textRight(16, 'Bold', self::INK, self::W - $p, 70, $this->fit((string) ($d['name'] ?? ''), 16, 'Bold', 360));
        $this->textRight(13, 'SemiBold', self::MUTED, self::W - $p, 94, (string) ($d['date'] ?? ''));

        $colW = (self::W - 2 * $p - 18) / 2;
        foreach ($cats as $i => $c) {
            $x = $p + ($i % 2) * ($colW + 18);
            $y = 130 + intdiv($i, 2) * ($panelH + 18);
            $this->rrect($x, $y, $colW, $panelH, 16, [16, 24, 40], 30);
            $this->rrect($x, $y, $colW, 4, 2, self::GOLD, 0);
            $this->text(18, 'Bold', self::INK, $x + 22, $y + 38, $this->t((string) $c['label']));
            $line = function (array $r, int $k, bool $up) use ($x, $y, $colW): void {
                $yy = $y + ($up ? 92 : 210) + $k * 30;
                $col = $up ? self::GOOD : self::BAD;
                $this->circle($x + 30, $yy - 5, 10, $up ? [24, 60, 44] : [70, 30, 34]);
                $this->textCenter(11, 'Bold', $col, $x + 30, $yy - 2, (string) ($k + 1));
                $this->text(14.5, 'SemiBold', self::INK, $x + 52, $yy, $this->fit((string) $r['name'], 14.5, 'SemiBold', $colW - 240));
                $v = (float) $r['delta'];
                $this->textRight(15, 'ExtraBold', $col, $x + $colW - 96, $yy, ($v >= 0 ? '+' : '−') . \short(abs($v)));
                if ($r['pct'] !== null) {
                    $pc = (float) $r['pct']; $this->textRight(12, 'Medium', self::MUTED, $x + $colW - 22, $yy, ($pc >= 0 ? '+' : '−') . \nf(abs($pc), abs($pc) < 10 ? 1 : 0) . ' %');
                }
            };
            $this->text(11, 'SemiBold', self::GOOD, $x + 22, $y + 64, mb_strtoupper($this->t('En hausse')), 1.2);
            foreach (array_slice($c['top'], 0, 3) as $k => $r) {
                $line($r, $k, true);
            }
            if (!$c['top']) {
                $this->text(13, 'Medium', self::MUTED, $x + 22, $y + 92, $this->t('Aucune progression'));
            }
            $this->text(11, 'SemiBold', self::BAD, $x + 22, $y + 184, mb_strtoupper($this->t('En baisse')), 1.2);
            foreach (array_slice($c['flop'], 0, 3) as $k => $r) {
                $line($r, $k, false);
            }
            if (!$c['flop']) {
                $this->text(13, 'Medium', self::MUTED, $x + 22, $y + 210, $this->t('Aucune baisse'));
            }
        }
        $this->text(11.5, 'Medium', [140, 152, 172], $p, $this->h - 18, 'Radar Galactique · radargalactique.com');
        $this->textRight(11.5, 'Medium', [140, 152, 172], self::W - $p, $this->h - 18, $this->t('Points gagnés ou perdus en 24 h, classements du jeu'));

        $out = imagecreatetruecolor(self::W, $this->h);
        imagecopyresampled($out, $im, 0, 0, 0, 0, self::W, $this->h, $W, $H);
        ob_start();
        imagepng($out, null, 6);
        return (string) ob_get_clean();
    }
}
