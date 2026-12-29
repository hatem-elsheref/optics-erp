<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Testing\TestResponse;

// Shared by the transfer tests. `test()->branch` sends, `test()->other` receives.

/**
 * @param  array<string, mixed>  $data
 */
function transferWrite(string $path, array $data = [], ?Branch $from = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($from ?? test()->branch)->id)
        ->postJson(test()->tenantUrl('/api/stock/transfers'.$path), $data);
}

function transferGet(string $path = '', ?Branch $from = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($from ?? test()->branch)->id)
        ->getJson(test()->tenantUrl('/api/stock/transfers'.$path));
}

/**
 * @param  list<array{0: ProductVariant, 1: int}>  $lines
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function transferBody(array $lines, ?Branch $to = null, array $extra = []): array
{
    return [
        'to_branch_id' => ($to ?? test()->other)->id,
        'lines' => array_map(fn (array $line): array => ['variant_id' => $line[0]->id, 'quantity' => $line[1]], $lines),
        ...$extra,
    ];
}

/**
 * Sends from `test()->branch` to `test()->other`; returns the transfer's id.
 *
 * @param  list<array{0: ProductVariant, 1: int}>  $lines
 */
function sentTransfer(array $lines): string
{
    return transferWrite('', transferBody($lines))->assertCreated()->json('data.id');
}
