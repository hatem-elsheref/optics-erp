<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Phone\Phone;

/** What the audit trail keeps of a supplier's fields: phones masked. */
final class SupplierAudit
{
    public const FIELDS = ['code', 'name', 'mobile', 'phone_alt', 'address', 'tax_id', 'notes'];

    /**
     * @param  list<string>  $fields
     * @param  array<string, mixed>|null  $raw  stored values to use instead of the model's current ones
     * @return array<string, mixed>
     */
    public static function values(Supplier $supplier, array $fields, ?array $raw = null): array
    {
        $values = [];

        foreach ($fields as $field) {
            $value = $raw === null ? $supplier->getAttribute($field) : ($raw[$field] ?? null);
            $values[$field] = $value !== null && in_array($field, ['mobile', 'phone_alt'], true) ? Phone::mask((string) $value) : $value;
        }

        return $values;
    }
}
