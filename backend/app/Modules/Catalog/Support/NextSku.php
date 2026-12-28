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
        // Sequences are kept per year: always the same one.
        return DocumentNumber::variant($this->numbers->handle('variant', CarbonImmutable::create(2000), shopWide: true));
    }
}
