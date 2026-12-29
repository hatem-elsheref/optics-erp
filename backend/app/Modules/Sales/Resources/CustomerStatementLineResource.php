<?php

declare(strict_types=1);

namespace App\Modules\Sales\Resources;

use App\Modules\Sales\Models\CustomerLedgerEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A statement line, as a customer's account is kept: `debit` is what the customer came to owe more, `credit` what they
 * owe less (the other one null), `balance` what they owed after it. Money owed, not cost. Needs what CustomerStatement
 * reads.
 *
 * @property-read CustomerLedgerEntry $resource
 */
final class CustomerStatementLineResource extends JsonResource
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
            ? ['debit' => null, 'credit' => substr($amount, 1)]
            : ['debit' => $amount, 'credit' => null];
    }
}
