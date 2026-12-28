<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Data\CustomerFilters;
use App\Modules\Customers\Queries\SearchCustomers;
use App\Modules\Customers\Requests\ListCustomersRequest;
use App\Modules\Customers\Resources\CustomerCsv;
use App\Shared\Http\CsvDownload;
use App\Shared\Phone\Phone;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The customer list, under the same filters and search, as a file. Each export goes in the trail
 * (`customer.exported`) with its filters and how many rows it holds; a search with 4 or more digits may be a phone
 * number, so it is written as "[number]".
 */
final class CustomerExportController extends Controller
{
    public function __invoke(ListCustomersRequest $request, SearchCustomers $searchCustomers, RecordAudit $audit): StreamedResponse
    {
        $filters = $request->filters();
        $query = $searchCustomers->matching($filters);
        $csv = new CustomerCsv($request->user()->locale);

        $audit->handle(new AuditEntry(event: 'customer.exported', data: [
            'filters' => self::filters($filters),
            'rows' => min($query->clone()->count(), CsvDownload::MAX_ROWS),
        ]));

        return CsvDownload::of('customers', $csv->headers(), $query, $csv->row(...));
    }

    /** @return array<string, string|bool> the filters given, and the archive side and order always */
    private static function filters(CustomerFilters $filters): array
    {
        $search = trim($filters->search ?? '');

        return array_filter([
            'q' => $search === '' ? null : (strlen(Phone::typedDigits($search)) >= 4 ? '[number]' : $search),
            'due' => $filters->due,
            'has_family' => $filters->hasFamily,
            'archived' => $filters->archived,
            'sort' => $filters->sort,
        ], fn (string|bool|null $value): bool => $value !== null);
    }
}
