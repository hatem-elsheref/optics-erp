<?php

declare(strict_types=1);

namespace App\Modules\Platform\Enums;

enum TenantStatus: string
{
    case Trial = 'trial';
    case Active = 'active';
    case Suspended = 'suspended';
}
