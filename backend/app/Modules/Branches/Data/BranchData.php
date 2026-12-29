<?php

declare(strict_types=1);

namespace App\Modules\Branches\Data;

use App\Modules\Branches\Enums\BranchKind;

/** A branch as its form sends it. Whether it is open is changed on its own (SetBranchActive). */
final readonly class BranchData
{
    public function __construct(
        public string $code,
        public string $name,
        public ?string $phone = null,
        public ?string $address = null,
        // Null: not said, so a new branch is a shop and an edited one stays what it is.
        public ?BranchKind $kind = null,
    ) {}

    /** @return array{code: string, name: string, phone: string|null, address: string|null, kind?: BranchKind} */
    public function attributes(): array
    {
        return [
            'code' => $this->code, 'name' => $this->name, 'phone' => $this->phone, 'address' => $this->address,
            ...($this->kind === null ? [] : ['kind' => $this->kind]),
        ];
    }
}
