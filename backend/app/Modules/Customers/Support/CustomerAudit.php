<?php

declare(strict_types=1);

namespace App\Modules\Customers\Support;

use App\Modules\Customers\Models\Customer;
use App\Shared\Phone\Phone;
use BackedEnum;
use Carbon\CarbonInterface;

/** What the audit trail keeps of a customer's fields: phones masked, dates as dates, enums as values. */
final class CustomerAudit
{
    public const FIELDS = [
        'code', 'name', 'mobile', 'mobile_alt', 'gender', 'birth_date', 'birth_date_estimated', 'notes', 'whatsapp_opt_in',
    ];

    /**
     * @param  list<string>  $fields
     * @param  array<string, mixed>|null  $raw  stored values to use instead of the model's current ones
     * @return array<string, mixed>
     */
    public static function values(Customer $customer, array $fields, ?array $raw = null): array
    {
        $values = [];

        foreach ($fields as $field) {
            $value = $raw === null ? $customer->getAttribute($field) : ($raw[$field] ?? null);
            $values[$field] = match (true) {
                $value === null => null,
                in_array($field, ['mobile', 'mobile_alt'], true) => Phone::mask((string) $value),
                $value instanceof CarbonInterface => $value->toDateString(),
                $value instanceof BackedEnum => $value->value,
                $field === 'birth_date' => substr((string) $value, 0, 10),
                in_array($field, ['birth_date_estimated', 'whatsapp_opt_in'], true) => (bool) $value,
                default => $value,
            };
        }

        return $values;
    }
}
