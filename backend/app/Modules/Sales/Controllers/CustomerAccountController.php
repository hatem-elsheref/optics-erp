<?php

declare(strict_types=1);

namespace App\Modules\Sales\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Queries\ShowCustomer;
use App\Modules\Customers\Resources\CustomerResource;
use App\Modules\Sales\Actions\SetCustomerOpeningBalance;
use App\Modules\Sales\Queries\CustomerStatement;
use App\Modules\Sales\Requests\CustomerOpeningRequest;
use App\Modules\Sales\Requests\CustomerStatementRequest;
use App\Modules\Sales\Resources\CustomerStatementCsv;
use App\Modules\Sales\Resources\CustomerStatementLineResource;
use App\Shared\Http\CsvDownload;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** A customer's account: the opening balance and the statement, on screen or as a file. */
final class CustomerAccountController extends Controller
{
    /** Answers with the customer's page as it now stands. */
    public function opening(
        CustomerOpeningRequest $request,
        Customer $customer,
        SetCustomerOpeningBalance $setOpening,
        ShowCustomer $show,
    ): JsonResponse {
        $customer = $setOpening->handle($customer, $request->opening());

        return response()->json(['data' => new CustomerResource($show->handle($customer))]);
    }

    public function statement(CustomerStatementRequest $request, Customer $customer, CustomerStatement $statements): JsonResponse
    {
        $statement = $statements->read(
            $customer,
            $request->range(),
            (int) $request->validated('page', 1),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($statement->lines, CustomerStatementLineResource::class, [
            'opening_balance' => $statement->opening,
            'closing_balance' => $statement->closing,
        ]);
    }

    /** The same lines as a file, oldest first and cut at CsvDownload::MAX_ROWS; no audit event. */
    public function export(CustomerStatementRequest $request, Customer $customer, CustomerStatement $statements): StreamedResponse
    {
        $csv = new CustomerStatementCsv($request->user()->locale);

        return CsvDownload::rows('statement-'.$customer->code, $csv->headers(), $statements->file($customer, $request->range(), $csv));
    }
}
