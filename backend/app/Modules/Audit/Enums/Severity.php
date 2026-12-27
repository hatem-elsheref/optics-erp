<?php

declare(strict_types=1);

namespace App\Modules\Audit\Enums;

/** How much an event deserves the manager's attention. */
enum Severity: string
{
    case Info = 'info';
    case Notice = 'notice';
    case Warning = 'warning';
    case Critical = 'critical';
}
