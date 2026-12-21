<?php
declare(strict_types=1);

namespace Radar\Collector;

/**
 * Traduit un changement de statut OGame (lettres i, I, v, b, o, a…) en événements.
 */
final class StatusDiff
{
    /** @return string[] */
    public static function events(string $from, string $to): array
    {
        $has = static fn(string $s, string $flag): bool => str_contains($s, $flag);
        $out = [];
        $wasInactive = $has($from, 'i') || $has($from, 'I');
        $isInactive = $has($to, 'i') || $has($to, 'I');
        if (!$wasInactive && $isInactive) {
            $out[] = 'became_inactive';
        } elseif ($wasInactive && !$isInactive) {
            $out[] = 'became_active';
        }
        if (!$has($from, 'v') && $has($to, 'v')) {
            $out[] = 'vacation_on';
        } elseif ($has($from, 'v') && !$has($to, 'v')) {
            $out[] = 'vacation_off';
        }
        if (!$has($from, 'b') && $has($to, 'b')) {
            $out[] = 'banned';
        } elseif ($has($from, 'b') && !$has($to, 'b')) {
            $out[] = 'unbanned';
        }
        if (!$has($from, 'o') && $has($to, 'o')) {
            $out[] = 'outlaw';
        }
        return $out;
    }
}
