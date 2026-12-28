<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests\Concerns;

use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Enums\Gender;
use App\Shared\Phone\Phone;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Validation\Rule;

/**
 * What a customer may hold, the same for creating and changing one. A change validates only the fields it sends.
 * The birth date comes as a date, or as an age that becomes 1 January of that year (estimated); not both.
 */
trait ValidatesCustomerInput
{
    /** A change sends only what it changes. */
    abstract protected function partial(): bool;

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $rules = [
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'mobile' => ['nullable', 'string', 'max:64', self::phone()],
            'mobile_alt' => ['nullable', 'string', 'max:64', self::phone()],
            'gender' => ['nullable', Rule::in(array_column(Gender::cases(), 'value'))],
            'birth_date' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.self::today()->toDateString()],
            'age' => ['nullable', 'integer', 'min:0', 'max:120', 'prohibits:birth_date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'whatsapp_opt_in' => ['boolean'],
        ];

        return $this->partial() ? array_map(fn (array $field): array => ['sometimes', ...$field], $rules) : $rules;
    }

    public function customerData(): CustomerData
    {
        $validated = $this->validated();
        $provided = array_keys($validated);

        if (array_key_exists('age', $validated)) {
            $provided[] = 'birth_date';
        }

        $age = $this->validated('age');
        $birthDate = $this->validated('birth_date');
        $gender = $this->validated('gender');

        return new CustomerData(
            provided: $this->partial() ? array_values(array_intersect(CustomerData::FIELDS, $provided)) : CustomerData::FIELDS,
            name: $this->validated('name'),
            mobile: $this->validated('mobile'),
            mobileAlt: $this->validated('mobile_alt'),
            gender: $gender === null ? null : Gender::from($gender),
            birthDate: match (true) {
                $age !== null => self::today()->subYears((int) $age)->startOfYear(),
                $birthDate !== null => CarbonImmutable::createFromFormat('!Y-m-d', $birthDate),
                default => null,
            },
            birthDateEstimated: $age !== null,
            notes: $this->validated('notes'),
            whatsappOptIn: (bool) $this->validated('whatsapp_opt_in', false),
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

    /** Ages and birth dates count on the Cairo calendar. */
    private static function today(): CarbonImmutable
    {
        return CarbonImmutable::now('Africa/Cairo')->startOfDay();
    }
}
