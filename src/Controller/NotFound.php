<?php
declare(strict_types=1);

namespace Radar\Controller;

final class NotFound extends \RuntimeException
{
    public function __construct(string $message = 'Page introuvable')
    {
        parent::__construct($message);
    }
}
