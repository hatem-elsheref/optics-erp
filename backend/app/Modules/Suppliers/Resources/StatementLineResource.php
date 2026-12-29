<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A statement line, as a supplier's account is kept: `credit` is what the shop came to owe more, `debit` what it owes
 * less (the other one null), `balance` what was owed after it. Money owed, not cost. Needs what SupplierStatement reads.
 *
 * @property-read SupplierLedgerEntry $resource
 */
final class StatementLineResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $entry = $this->resource;
        $branch = $entry->branch;

        return [
            'id' => $entry->id,
            'date' => $entry->occurred_on->toDateString(),
            'type' => $entry->type->value,
            'number' => $entry->getAttribute('number'),
            'source' => ['type' => $entry->source_type, 'id' => $entry->source_id],
            'branch' => $branch === null ? null : ['id' => $branch->id, 'name' => $branch->name, 'code' => $branch->code],
            ...self::sides($entry->amount),
            'balance' => (string) $entry->getAttribute('balance'),
        ];
    }

    /** @return array{debit: string|null, credit: string|null} */
    public static function sides(string $amount): array
    {
        return str_starts_with($amount, '-')
            ? ['debit' => substr($amount, 1), 'credit' => null]
            : ['debit' => null, 'credit' => $amount];
    }
}
