<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** A role as its form sends it. */
final readonly class RoleData
{
    /** @param  list<string>  $permissions  names from the catalogue, never `*` */
    public function __construct(
        public string $name,
        public array $permissions,
    ) {}
}
