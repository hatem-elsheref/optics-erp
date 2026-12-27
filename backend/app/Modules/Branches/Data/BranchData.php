<?php

declare(strict_types=1);

namespace App\Modules\Branches\Data;

/** A branch as its form sends it. Whether it is open is changed on its own (SetBranchActive). */
final readonly class BranchData
{
    public function __construct(
        public string $code,
        public string $name,
        public ?string $phone = null,
        public ?string $address = null,
    ) {}

    /** @return array{code: string, name: string, phone: string|null, address: string|null} */
    public function attributes(): array
    {
        return ['code' => $this->code, 'name' => $this->name, 'phone' => $this->phone, 'address' => $this->address];
    }
}
