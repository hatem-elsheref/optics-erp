<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Queries\SearchCustomers;
use App\Modules\Customers\Requests\ListCustomersRequest;
use App\Modules\Customers\Resources\CustomerCsv;
use App\Shared\Http\CsvDownload;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The customer list, under the same filters and search, as a file. */
final class CustomerExportController extends Controller
{
    public function __invoke(ListCustomersRequest $request, SearchCustomers $searchCustomers): StreamedResponse
    {
        $csv = new CustomerCsv($request->user()->locale);

        return CsvDownload::of('customers', $csv->headers(), $searchCustomers->matching($request->filters()), $csv->row(...));
    }
}
