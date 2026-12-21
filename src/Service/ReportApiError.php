<?php
declare(strict_types=1);

namespace Radar\Service;

/** Erreur de lecture d'une clé de rapport : le message est un code court (no_access, bad_key, not_found, unreachable, api_<code>). */
final class ReportApiError extends \RuntimeException
{
}
