<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests\Concerns;

use App\Modules\Suppliers\Data\SupplierData;
use App\Shared\Phone\Phone;
use Closure;

/** What a supplier may hold, the same for creating and changing one. A change validates only the fields it sends. */
trait ValidatesSupplierInput
{
    /** A change sends only what it changes. */
    abstract protected function partial(): bool;

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $rules = [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'mobile' => ['nullable', 'string', 'max:64', self::phone()],
            'phone_alt' => ['nullable', 'string', 'max:64', self::phone()],
            'address' => ['nullable', 'string', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];

        return $this->partial() ? array_map(fn (array $field): array => ['sometimes', ...$field], $rules) : $rules;
    }

    public function supplierData(): SupplierData
    {
        $provided = array_keys($this->validated());

        return new SupplierData(
            provided: $this->partial() ? array_values(array_intersect(SupplierData::FIELDS, $provided)) : SupplierData::FIELDS,
            name: $this->validated('name'),
            mobile: $this->validated('mobile'),
            phoneAlt: $this->validated('phone_alt'),
            address: $this->validated('address'),
            taxId: $this->validated('tax_id'),
            notes: $this->validated('notes'),
        );
    }

    /** Any number Phone::parse accepts; blank is none. */
    private static function phone(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value) || Phone::parse($value) === null) {
                $fail('phone_invalid');
            }
        };
    }
}
