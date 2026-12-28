<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;

/** The next variant SKU: one sequence for the shop's whole life. Call inside the transaction that saves the variant. */
final class NextSku
{
    public function __construct(private readonly AllocateDocumentNumber $numbers) {}

    public function handle(): string
    {
        return $this->block(1)[0];
    }

    /** @return list<string> `count` SKUs in a row, taken at once */
    public function block(int $count): array
    {
        // Sequences are kept per year: always the same one.
        $first = $this->numbers->reserve('variant', CarbonImmutable::create(2000), true, $count);

        return array_map(DocumentNumber::variant(...), range($first, $first + $count - 1));
    }
}
