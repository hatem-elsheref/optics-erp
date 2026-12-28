<?php

declare(strict_types=1);

namespace App\Modules\Customers\Data;

use App\Modules\Customers\Enums\Gender;
use Carbon\CarbonImmutable;

/**
 * A customer's own fields as the form sends them. An update changes only the fields it carried (`provided`); a creation
 * carries them all. An age has already become an estimated birth date.
 */
final readonly class CustomerData
{
    public const FIELDS = ['name', 'mobile', 'mobile_alt', 'gender', 'birth_date', 'notes', 'whatsapp_opt_in'];

    /** @param  list<string>  $provided  of FIELDS */
    public function __construct(
        public array $provided = self::FIELDS,
        public ?string $name = null,
        public ?string $mobile = null,
        public ?string $mobileAlt = null,
        public ?Gender $gender = null,
        public ?CarbonImmutable $birthDate = null,
        public bool $birthDateEstimated = false,
        public ?string $notes = null,
        public bool $whatsappOptIn = false,
    ) {}

    /**
     * The columns to write. `whatsapp_opt_in_at` is the caller's: it depends on what was there before.
     *
     * @return array<string, mixed>
     */
    public function attributes(): array
    {
        $all = [
            'name' => $this->name,
            'mobile' => $this->mobile,
            'mobile_alt' => $this->mobileAlt,
            'gender' => $this->gender,
            'birth_date' => $this->birthDate?->toDateString(),
            'notes' => $this->notes,
            'whatsapp_opt_in' => $this->whatsappOptIn,
        ];
        $attributes = array_intersect_key($all, array_flip($this->provided));

        if (array_key_exists('birth_date', $attributes)) {
            $attributes['birth_date_estimated'] = $this->birthDate !== null && $this->birthDateEstimated;
        }

        return $attributes;
    }
}
