<?php
declare(strict_types=1);

namespace Radar\Core;

/**
 * Client HTTP sortant (cURL). Un seul point de sortie pour l'API OGame, Discord, Telegram et le push web.
 */
final class Http
{
    /**
     * @return array{status:int, body:string, headers:array<string,string>}
     */
    public static function request(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 30): array
    {
        if (!preg_match('#^https?://#', $url)) {
            throw new \InvalidArgumentException('URL refusée');
        }
        $ch = curl_init($url);
        $respHeaders = [];
        $h = [];
        foreach ($headers as $k => $v) {
            $h[] = $k . ': ' . $v;
        }
        if (!array_key_exists('User-Agent', $headers)) {
            $h[] = 'User-Agent: ' . Config::get('HTTP_USER_AGENT', 'RadarGalactique/1.0 (+' . Config::appUrl() . ')');
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HTTPHEADER => $h,
            CURLOPT_ENCODING => '',
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_HEADERFUNCTION => function ($ch, string $line) use (&$respHeaders): int {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) {
                    $respHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return strlen($line);
            },
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $out = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($out === false) {
            throw new \RuntimeException('HTTP ' . $method . ' ' . $url . ' : ' . $err);
        }
        return ['status' => $status, 'body' => (string) $out, 'headers' => $respHeaders];
    }

    public static function postJson(string $url, array $data, array $headers = []): array
    {
        return self::request('POST', $url, ['Content-Type' => 'application/json'] + $headers, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
}
