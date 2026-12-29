<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\RecordPayment;
use App\Modules\Suppliers\Actions\VoidPayment;
use App\Modules\Suppliers\Queries\ListPayments;
use App\Modules\Suppliers\Queries\ShowPayment;
use App\Modules\Suppliers\Requests\ListAccountDocumentsRequest;
use App\Modules\Suppliers\Requests\StorePaymentRequest;
use App\Modules\Suppliers\Requests\ViewSupplierDocumentRequest;
use App\Modules\Suppliers\Requests\VoidPaymentRequest;
use App\Modules\Suppliers\Resources\PaymentResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class SupplierPaymentController extends Controller
{
    public function index(ListAccountDocumentsRequest $request, ListPayments $list): JsonResponse
    {
        $page = $list->handle($request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, PaymentResource::class);
    }

    public function show(ViewSupplierDocumentRequest $request, string $payment, ShowPayment $show): JsonResponse
    {
        return response()->json(['data' => new PaymentResource($show->handle($payment))]);
    }

    public function store(StorePaymentRequest $request, RecordPayment $record, ShowPayment $show): JsonResponse
    {
        $payment = $record->handle($request->paymentData(), $request->user());

        // 200 for a retry answered with the payment its ref already recorded.
        return response()->json(['data' => new PaymentResource($show->handle($payment->id))], $payment->wasRecentlyCreated ? 201 : 200);
    }

    public function void(VoidPaymentRequest $request, string $payment, VoidPayment $void, ShowPayment $show): JsonResponse
    {
        $voided = $void->handle($payment, $request->reason(), $request->user());

        return response()->json(['data' => new PaymentResource($show->handle($voided->id))]);
    }
}
