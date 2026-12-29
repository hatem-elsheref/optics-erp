<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

/**
 * A supplier's own fields as the form sends them. An update changes only the fields it carried (`provided`); a creation
 * carries them all. Code, balance and the opening flag are never the form's.
 */
final readonly class SupplierData
{
    public const FIELDS = ['name', 'mobile', 'phone_alt', 'address', 'tax_id', 'notes'];

    /** @param  list<string>  $provided  of FIELDS */
    public function __construct(
        public array $provided = self::FIELDS,
        public ?string $name = null,
        public ?string $mobile = null,
        public ?string $phoneAlt = null,
        public ?string $address = null,
        public ?string $taxId = null,
        public ?string $notes = null,
    ) {}

    /** @return array<string, string|null> the columns to write */
    public function attributes(): array
    {
        return array_intersect_key([
            'name' => $this->name,
            'mobile' => $this->mobile,
            'phone_alt' => $this->phoneAlt,
            'address' => $this->address,
            'tax_id' => $this->taxId,
            'notes' => $this->notes,
        ], array_flip($this->provided));
    }
}
