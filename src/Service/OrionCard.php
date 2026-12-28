<?php
declare(strict_types=1);

namespace Radar\Service;

/**
 * Bilan Orion d'une journée, en image à partager (Discord, forum) :
 * gain net, gains, pertes, vaisseaux gagnés (détail) et ressources gagnées (détail).
 *
 * Données attendues :
 *   ['lang' => 'fr', 'universe' => 'FR · Dawn', 'player' => 'Le Kid', 'date' => '28/12/2026',
 *    'gain' => MSU, 'lost' => MSU, 'rewards' => n, 'battles' => n,
 *    'ships' => [['name' => 'Chasseur léger', 'qty' => 137, 'value' => MSU], …],
 *    'res' => ['metal' => quantité, 'crystal' => quantité, 'deuterium' => quantité],
 *    'losses' => [['name' => …, 'qty' => n, 'value' => MSU], …]]
 * Valeurs en MSU : 1 cristal = 1,5 métal, 1 deutérium = 3 métal ; vaisseaux au coût de construction.
 */
final class OrionCard extends DigestImage
{
    private const GOLD = [245, 181, 68], GOOD = [110, 214, 150], BAD = [240, 130, 130], INK = [242, 245, 250], MUTED = [150, 162, 182];
    /** Mêmes couleurs que la page de suivi du site. */
    private const RES = ['metal' => ['Métal', [152, 135, 239], 1.0], 'crystal' => ['Cristal', [226, 77, 139], 1.5], 'deuterium' => ['Deutérium', [210, 142, 5], 3.0]];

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
        $ships = array_values(array_filter($d['ships'] ?? [], fn ($s) => ($s['qty'] ?? 0) > 0));
        usort($ships, fn ($a, $b) => $b['value'] <=> $a['value']);
        $shown = array_slice($ships, 0, 9);
        if (count($ships) > 9) {
            $rest = array_slice($ships, 9);
            $shown[] = ['name' => $this->t('Autres'), 'qty' => array_sum(array_column($rest, 'qty')), 'value' => array_sum(array_column($rest, 'value'))];
        }
        $losses = array_values(array_filter($d['losses'] ?? [], fn ($s) => ($s['qty'] ?? 0) > 0));
        usort($losses, fn ($a, $b) => $b['value'] <=> $a['value']);

        // Hauteur : la colonne la plus haute (vaisseaux à gauche ; ressources puis pertes à droite)
        $rowH = 34;
        $left = 58 + max(1, count($shown)) * $rowH + 14;
        $right = 58 + 186 + 18 + ($losses ? 58 + min(3, count($losses)) * 30 + 10 : 0);
        $top = 214;
        $this->h = (int) max(560, $top + max($left, $right) + 58);
        $W = self::W * self::S;
        $H = $this->h * self::S;
        $this->im = imagecreatetruecolor($W, $H);
        $im = $this->im;
        imagealphablending($im, true);
        $this->backdrop($W, $H);

        $p = 44;
        // En-tête : univers, titre, joueur et date
        $this->text(13, 'ExtraBold', self::GOLD, $p, 52, mb_strtoupper('Orion · ' . ($d['universe'] ?? '')), 2.2);
        $this->text(31, 'ExtraBold', self::INK, $p, 92, $this->t('Bilan Orion du jour'));
        $this->textRight(18, 'Bold', self::INK, self::W - $p, 70, (string) ($d['player'] ?? ''));
        $this->textRight(14, 'SemiBold', self::MUTED, self::W - $p, 94, (string) ($d['date'] ?? ''));

        // Indicateurs : gain net, gains, pertes, activité
        $gain = (float) ($d['gain'] ?? 0);
        $lost = (float) ($d['lost'] ?? 0);
        $net = $gain - $lost;
        $kw = (self::W - 2 * $p - 3 * 14) / 4;
        $kpis = [
            [$this->t('Gain net'), ($net >= 0 ? '+' : '−') . \short(abs($net)), $net >= 0 ? self::GOOD : self::BAD, 'MSU'],
            [$this->t('Gains'), '+' . \short($gain), self::GOOD, $gain > 0 && $lost > 0 ? $this->t('rentabilité') . ' ×' . \nf($gain / $lost, 1) : 'MSU'],
            [$this->t('Pertes'), $lost > 0 ? '−' . \short($lost) : '0', $lost > 0 ? self::BAD : self::MUTED, 'MSU'],
            [$this->t('Activité'), \nf((int) ($d['rewards'] ?? 0)), self::INK, $this->t('récompenses') . ' · ' . \nf((int) ($d['battles'] ?? 0)) . ' ' . $this->t('combats')],
        ];
        foreach ($kpis as $i => [$label, $value, $col, $sub]) {
            $x = $p + $i * ($kw + 14);
            $this->rrect($x, 118, $kw, 80, 14, [16, 24, 40], 38);
            $this->rrect($x, 118, 4, 80, 2, $col, 0);
            $this->text(11.5, 'SemiBold', self::MUTED, $x + 18, 142, mb_strtoupper($label), 1.2);
            $this->text(25, 'ExtraBold', $col, $x + 18, 176, $value);
            $this->text(11.5, 'Medium', self::MUTED, $x + 18, 192, $this->fit($sub, 11.5, 'Medium', $kw - 30));
        }

        // Colonne gauche : vaisseaux gagnés, une barre par type (valeur au coût de construction)
        $colW = (self::W - 2 * $p - 18) / 2;
        $x = $p;
        $this->rrect($x, $top, $colW, $left, 16, [16, 24, 40], 38);
        $this->rrect($x, $top, $colW, 4, 2, [92, 200, 255], 0);
        $this->text(17, 'Bold', self::INK, $x + 20, $top + 36, $this->t('Vaisseaux gagnés'));
        $shipVal = array_sum(array_column($ships, 'value'));
        $shipQty = array_sum(array_column($ships, 'qty'));
        $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $top + 36, \nf($shipQty) . ' · ' . \short($shipVal) . ' MSU');
        if (!$shown) {
            $this->text(14, 'Medium', self::MUTED, $x + 20, $top + 76, $this->t('Aucun vaisseau gagné.'));
        }
        $max = $shown ? max(array_column($shown, 'value')) : 1;
        foreach ($shown as $i => $s) {
            $y = $top + 58 + $i * $rowH;
            $name = $this->fit($this->t((string) $s['name']), 13.5, 'SemiBold', 170);
            $this->text(13.5, 'SemiBold', self::INK, $x + 20, $y + 15, $name);
            $this->textRight(13.5, 'Bold', self::INK, $x + 262, $y + 15, '×' . \nf((int) $s['qty']));
            $bx = $x + 276;
            $bw = $colW - 276 - 104;
            $this->rrect($bx, $y + 5, $bw, 12, 6, [255, 255, 255], 112);
            $this->rrect($bx, $y + 5, max(6, $bw * ($s['value'] / max(1, $max))), 12, 6, [92, 200, 255], 10);
            $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $y + 15, \short((float) $s['value']));
        }

        // Colonne droite : ressources gagnées (anneau en MSU, quantités brutes à côté)
        $x = $p + $colW + 18;
        $rh = 58 + 186;
        $this->rrect($x, $top, $colW, $rh, 16, [16, 24, 40], 38);
        $this->rrect($x, $top, $colW, 4, 2, self::GOLD, 0);
        $this->text(17, 'Bold', self::INK, $x + 20, $top + 36, $this->t('Ressources gagnées'));
        $res = $d['res'] ?? [];
        $resVal = 0.0;
        foreach (self::RES as $k => [, , $f]) {
            $resVal += (float) ($res[$k] ?? 0) * $f;
        }
        $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $top + 36, \short($resVal) . ' MSU');
        $cx = $x + 20 + 82;
        $cy = $top + 58 + 88;
        $this->ring($cx, $cy, 74, 22, $res, $resVal);
        $this->textCenter(16, 'ExtraBold', self::INK, $cx, $cy + 2, \short($resVal));
        $this->textCenter(10.5, 'SemiBold', self::MUTED, $cx, $cy + 18, 'MSU');
        $lx = $x + 210;
        $i = 0;
        foreach (self::RES as $k => [$label, $col, $f]) {
            $q = (float) ($res[$k] ?? 0);
            $y = $top + 78 + $i * 56;
            $this->circle($lx + 6, $y - 5, 6, $col);
            $this->text(14, 'Bold', self::INK, $lx + 20, $y, $this->t($label));
            $this->textRight(15, 'ExtraBold', self::INK, $x + $colW - 20, $y, \short($q));
            $share = $resVal > 0 ? $q * $f / $resVal * 100 : 0;
            $this->text(12, 'Medium', self::MUTED, $lx + 20, $y + 20, \pct($share, $share < 10 ? 1 : 0) . ' ' . $this->t('de la valeur'));
            $this->textRight(12, 'Medium', self::MUTED, $x + $colW - 20, $y + 20, \short($q * $f) . ' MSU');
            $i++;
        }

        // Pertes du jour (vaisseaux perdus en combat d'anomalie)
        if ($losses) {
            $y0 = $top + $rh + 18;
            $lh = 58 + min(3, count($losses)) * 30 + 10;
            $this->rrect($x, $y0, $colW, $lh, 16, [16, 24, 40], 38);
            $this->rrect($x, $y0, $colW, 4, 2, self::BAD, 0);
            $this->text(17, 'Bold', self::INK, $x + 20, $y0 + 36, $this->t('Pertes'));
            $this->textRight(13, 'SemiBold', self::BAD, $x + $colW - 20, $y0 + 36, '−' . \short($lost) . ' MSU');
            foreach (array_slice($losses, 0, 3) as $j => $s) {
                $y = $y0 + 70 + $j * 30;
                $this->text(13.5, 'SemiBold', self::INK, $x + 20, $y, $this->fit($this->t((string) $s['name']), 13.5, 'SemiBold', 260) . '  ×' . \nf((int) $s['qty']));
                $this->textRight(13, 'SemiBold', self::MUTED, $x + $colW - 20, $y, '−' . \short((float) $s['value']));
            }
        }

        $this->text(11.5, 'Medium', [140, 152, 172], $p, $this->h - 20, 'Radar Galactique · radargalactique.com');
        $this->textRight(11.5, 'Medium', [140, 152, 172], self::W - $p, $this->h - 20, $this->t('Vaisseaux au coût de construction · 1 cristal = 1,5 métal, 1 deutérium = 3 métal'));

        $out = imagecreatetruecolor(self::W, $this->h);
        imagecopyresampled($out, $im, 0, 0, 0, 0, self::W, $this->h, $W, $H);
        ob_start();
        imagepng($out, null, 6);
        return (string) ob_get_clean();
    }

    /** Fond du résumé Discord (image, voiles, liseré dégradé). */
    private function backdrop(int $W, int $H): void
    {
        $im = $this->im;
        $bgFile = dirname(__DIR__, 2) . '/resources/img/digest-bg.jpg';
        $bg = is_file($bgFile) ? @imagecreatefromjpeg($bgFile) : false;
        if ($bg) {
            $ratio = max($W / imagesx($bg), $H / imagesy($bg));
            $sw = (int) ($W / $ratio);
            $sh = (int) ($H / $ratio);
            imagecopyresampled($im, $bg, 0, 0, (int) ((imagesx($bg) - $sw) / 2), (int) ((imagesy($bg) - $sh) / 2), $W, $H, $sw, $sh);
        } else {
            imagefilledrectangle($im, 0, 0, $W, $H, $this->c([10, 16, 32]));
        }
        for ($x = 0; $x < $W; $x += 4) {
            imagefilledrectangle($im, $x, 0, $x + 3, $H, imagecolorallocatealpha($im, 4, 8, 18, min(127, (int) round(20 + 70 * ($x / $W)))));
        }
        imagefilledrectangle($im, 0, 0, $W, $H, imagecolorallocatealpha($im, 6, 10, 22, 70));
        for ($x = 0; $x < $W; $x++) {
            $t = $x / $W;
            imageline($im, $x, 0, $x, 5 * self::S, $this->c([(int) (245 - 153 * $t), (int) (181 + 19 * $t), (int) (68 + 187 * $t)]));
        }
    }

    /** Anneau des ressources en MSU : chaque part est un polygone (bords lisses), avec un petit écart entre les parts. */
    private function ring(float $cx, float $cy, float $r, float $th, array $res, float $total): void
    {
        $S = self::S;
        $seg = function (float $from, float $to, array $col, int $alpha = 0) use ($cx, $cy, $r, $th, $S): void {
            $pts = [];
            $n = max(2, (int) ceil(($to - $from) / 1.5));
            for ($k = 0; $k <= $n; $k++) {
                $a = deg2rad($from + ($to - $from) * $k / $n);
                $pts[] = ($cx + cos($a) * $r) * $S;
                $pts[] = ($cy + sin($a) * $r) * $S;
            }
            for ($k = $n; $k >= 0; $k--) {
                $a = deg2rad($from + ($to - $from) * $k / $n);
                $pts[] = ($cx + cos($a) * ($r - $th)) * $S;
                $pts[] = ($cy + sin($a) * ($r - $th)) * $S;
            }
            imagefilledpolygon($this->im, array_map('intval', $pts), $this->c($col, $alpha));
        };
        if ($total <= 0) {
            $seg(0, 359.9, [255, 255, 255], 110);
            return;
        }
        $a = -90.0;
        foreach (self::RES as $k => [, $col, $f]) {
            $sweep = (float) ($res[$k] ?? 0) * $f / $total * 360;
            if ($sweep <= 0) {
                continue;
            }
            $gap = $sweep > 8 && $sweep < 359 ? 1.6 : 0.0;
            $seg($a + $gap / 2, $a + $sweep - $gap / 2, $col);
            $a += $sweep;
        }
    }
}
