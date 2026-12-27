<?php

declare(strict_types=1);

namespace App\Modules\Auth\Data;

/** The first person of a new shop. */
final readonly class OwnerData
{
    /** @param  string  $phone  E.164 */
    public function __construct(
        public string $name,
        public string $phone,
        public ?string $username,
        public string $password,
        public string $branchId,
    ) {}
}
