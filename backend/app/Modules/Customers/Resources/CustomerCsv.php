<?php

declare(strict_types=1);

namespace App\Modules\Customers\Resources;

use App\Modules\Customers\Models\Customer;
use App\Shared\Http\CsvDownload;

/** The customer list as CSV columns, worded in one language. Needs what the list loads. */
final readonly class CustomerCsv
{
    private const COLUMNS = [
        'code', 'name', 'mobile', 'mobile_verified', 'mobile_alt', 'family', 'last_exam_on', 'next_exam_due_on', 'branch', 'created_at',
    ];

    public function __construct(private string $locale) {}

    /** @return list<string> */
    public function headers(): array
    {
        return array_map(fn (string $column): string => $this->word('customers.'.$column), self::COLUMNS);
    }

    /** @return list<string|null> */
    public function row(Customer $customer): array
    {
        return [
            $customer->code,
            $customer->name,
            $customer->mobile,
            $customer->mobile === null ? null : $this->word($customer->mobile_verified ? 'yes' : 'no'),
            $customer->mobile_alt,
            $customer->family === null ? null : ($customer->family->name ?? $this->word('customers.in_family')),
            $customer->getAttribute('last_exam_on')?->toDateString(),
            $customer->next_exam_due_on?->toDateString(),
            $customer->createdBranch->name,
            CsvDownload::time($customer->created_at),
        ];
    }

    private function word(string $key): string
    {
        return (string) trans('export.'.$key, locale: $this->locale);
    }
}
