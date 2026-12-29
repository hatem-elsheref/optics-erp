<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\ArchiveSupplier;
use App\Modules\Suppliers\Actions\RestoreSupplier;
use App\Modules\Suppliers\Actions\SetOpeningBalance;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Queries\ShowSupplier;
use App\Modules\Suppliers\Requests\ArchiveSupplierRequest;
use App\Modules\Suppliers\Requests\OpeningBalanceRequest;
use App\Modules\Suppliers\Resources\SupplierResource;
use Illuminate\Http\JsonResponse;

/** Archive, restore and the opening balance: each answers with the supplier as it now stands. */
final class SupplierAccountController extends Controller
{
    public function archive(ArchiveSupplierRequest $request, Supplier $supplier, ArchiveSupplier $archive, ShowSupplier $show): JsonResponse
    {
        return response()->json(['data' => new SupplierResource($show->handle($archive->handle($supplier)))]);
    }

    public function restore(ArchiveSupplierRequest $request, Supplier $supplier, RestoreSupplier $restore, ShowSupplier $show): JsonResponse
    {
        return response()->json(['data' => new SupplierResource($show->handle($restore->handle($supplier)))]);
    }

    public function opening(
        OpeningBalanceRequest $request,
        Supplier $supplier,
        SetOpeningBalance $setOpening,
        ShowSupplier $show,
    ): JsonResponse {
        $supplier = $setOpening->handle($supplier, $request->openingBalance());

        return response()->json(['data' => new SupplierResource($show->handle($supplier))]);
    }
}
