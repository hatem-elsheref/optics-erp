<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** What the staff list is narrowed to (null leaves that side open), and its order. */
final readonly class UserFilters
{
    public function __construct(
        public ?string $search = null,
        public ?string $roleId = null,
        public ?string $branchId = null,
        public ?bool $isActive = null,
        public string $sort = 'name',
    ) {}
}
