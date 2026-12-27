<?php

declare(strict_types=1);

namespace App\Modules\Platform\Data;

/** Active rows, which is what the limits count. */
final readonly class TenantUsage
{
    public function __construct(
        public int $branches,
        public int $users,
    ) {}
}
