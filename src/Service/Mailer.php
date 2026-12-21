<?php
declare(strict_types=1);

namespace Radar\Service;

use Radar\Core\Config;
use Radar\Core\Log;

/**
 * Envoi d'e-mails en SMTP authentifié (SSL implicite sur 465, STARTTLS sur 587).
 * Sans SMTP_HOST, le message est écrit dans le journal (développement).
 */
final class Mailer
{
    public static function send(string $to, string $subject, string $text): void
    {
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            throw new \InvalidArgumentException('Adresse invalide');
        }
        $host = Config::get('SMTP_HOST');
        $from = (string) Config::get('MAIL_FROM', 'no-reply@localhost');
        if (!$host) {
            Log::info('e-mail (SMTP non configuré)', ['to' => $to, 'subject' => $subject, 'text' => $text]);
            return;
        }
        $port = Config::int('SMTP_PORT', 465);
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host]]);
        $remote = ($port === 465 ? 'ssl://' : 'tcp://') . $host . ':' . $port;
        $fp = stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) {
            throw new \RuntimeException("SMTP : connexion impossible ($errstr)");
        }
        stream_set_timeout($fp, 20);
        $read = static function () use ($fp): string {
            $data = '';
            while (($line = fgets($fp, 1024)) !== false) {
                $data .= $line;
                if (isset($line[3]) && $line[3] === ' ') {
                    break;
                }
            }
            return $data;
        };
        $cmd = static function (string $c, array $ok) use ($fp, $read): string {
            fwrite($fp, $c . "\r\n");
            $r = $read();
            if (!in_array((int) substr($r, 0, 3), $ok, true)) {
                throw new \RuntimeException('SMTP : réponse inattendue à ' . strtok($c, ' ') . ' : ' . trim($r));
            }
            return $r;
        };
        $read();
        $ehloHost = parse_url(Config::appUrl(), PHP_URL_HOST) ?: 'localhost';
        $cmd('EHLO ' . $ehloHost, [250]);
        if ($port !== 465) {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new \RuntimeException('SMTP : STARTTLS impossible');
            }
            $cmd('EHLO ' . $ehloHost, [250]);
        }
        $cmd('AUTH LOGIN', [334]);
        $cmd(base64_encode((string) Config::get('SMTP_USER', $from)), [334]);
        $cmd(base64_encode((string) Config::get('SMTP_PASSWORD', '')), [235]);
        $cmd('MAIL FROM:<' . $from . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);
        $headers = [
            'From: ' . Config::get('APP_NAME', 'Radar Galactique') . ' <' . $from . '>',
            'To: <' . $to . '>',
            'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
            'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
            'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $ehloHost . '>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        $body = implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($text)) . "\r\n.";
        $cmd($body, [250]);
        $cmd('QUIT', [221]);
        fclose($fp);
    }
}
