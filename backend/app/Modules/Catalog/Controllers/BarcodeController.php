<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\GenerateBarcodes;
use App\Modules\Catalog\Queries\LookupBarcode;
use App\Modules\Catalog\Requests\GenerateBarcodesRequest;
use App\Modules\Catalog\Requests\LookupBarcodeRequest;
use App\Modules\Catalog\Resources\VariantWithProductResource;
use Illuminate\Http\JsonResponse;

final class BarcodeController extends Controller
{
    /** The variant as anywhere else, plus its product and the current branch's quantity and shelf. */
    public function lookup(LookupBarcodeRequest $request, LookupBarcode $lookupBarcode): JsonResponse
    {
        $found = $lookupBarcode->handle($request->validated('barcode'));
        abort_if($found === null, 404);

        return response()->json(['data' => [
            ...(new VariantWithProductResource($found['variant']))->resolve($request),
            'quantity_here' => $found['quantity_here'],
            'location_here' => $found['location_here'],
        ]]);
    }

    public function generate(GenerateBarcodesRequest $request, GenerateBarcodes $generateBarcodes): JsonResponse
    {
        $generated = $generateBarcodes->handle($request->validated('product_id'));

        return response()->json(['data' => null, 'meta' => ['generated' => $generated]]);
    }
}
