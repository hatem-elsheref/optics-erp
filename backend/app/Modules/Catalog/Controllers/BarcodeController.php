<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\GenerateBarcodes;
use App\Modules\Catalog\Queries\LookupBarcode;
use App\Modules\Catalog\Requests\GenerateBarcodesRequest;
use App\Modules\Catalog\Requests\LookupBarcodeRequest;
use App\Modules\Catalog\Resources\BrandResource;
use App\Modules\Catalog\Resources\VariantResource;
use Illuminate\Http\JsonResponse;

final class BarcodeController extends Controller
{
    /** The variant as anywhere else, plus its product and the current branch's quantity. */
    public function lookup(LookupBarcodeRequest $request, LookupBarcode $lookupBarcode): JsonResponse
    {
        $found = $lookupBarcode->handle($request->validated('barcode'));
        abort_if($found === null, 404);

        $product = $found['variant']->product;

        return response()->json(['data' => [
            ...(new VariantResource($found['variant']))->resolve($request),
            'product' => [
                'id' => $product->id,
                'name' => $product->name,
                'kind' => $product->kind->value,
                'brand' => $product->brand === null ? null : (new BrandResource($product->brand))->toArray($request),
            ],
            'quantity_here' => $found['quantity_here'],
        ]]);
    }

    public function generate(GenerateBarcodesRequest $request, GenerateBarcodes $generateBarcodes): JsonResponse
    {
        $generated = $generateBarcodes->handle($request->validated('product_id'));

        return response()->json(['data' => null, 'meta' => ['generated' => $generated]]);
    }
}
