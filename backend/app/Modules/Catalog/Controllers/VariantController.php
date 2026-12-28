<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\AddVariants;
use App\Modules\Catalog\Actions\UpdateVariant;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Queries\ListVariants;
use App\Modules\Catalog\Requests\AddVariantsRequest;
use App\Modules\Catalog\Requests\ListVariantsRequest;
use App\Modules\Catalog\Requests\UpdateVariantRequest;
use App\Modules\Catalog\Resources\VariantResource;
use App\Modules\Catalog\Resources\VariantWithProductResource;
use Illuminate\Http\JsonResponse;

final class VariantController extends Controller
{
    public function index(ListVariantsRequest $request, ListVariants $listVariants): JsonResponse
    {
        $variants = $listVariants->handle($request->ids());

        return response()->json(['data' => VariantWithProductResource::collection($variants)->resolve($request)]);
    }

    public function store(AddVariantsRequest $request, Product $product, AddVariants $addVariants): JsonResponse
    {
        $result = $addVariants->handle($product, $request->newVariants());

        return response()->json([
            'data' => VariantResource::collection($result['created'])->resolve($request),
            'meta' => ['created' => count($result['created']), 'skipped' => $result['skipped']],
        ], 201);
    }

    public function update(UpdateVariantRequest $request, ProductVariant $variant, UpdateVariant $updateVariant): JsonResponse
    {
        return response()->json(['data' => new VariantResource($updateVariant->handle($variant, $request->variantData()))]);
    }
}
