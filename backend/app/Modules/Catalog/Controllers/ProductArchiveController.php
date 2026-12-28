<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\ArchiveProduct;
use App\Modules\Catalog\Actions\RestoreProduct;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Queries\ShowProduct;
use App\Modules\Catalog\Requests\ArchiveProductRequest;
use App\Modules\Catalog\Resources\ProductResource;
use Illuminate\Http\JsonResponse;

final class ProductArchiveController extends Controller
{
    public function archive(ArchiveProductRequest $request, Product $product, ArchiveProduct $archive, ShowProduct $show): JsonResponse
    {
        return response()->json(['data' => new ProductResource($show->handle($archive->handle($product)))]);
    }

    public function restore(ArchiveProductRequest $request, Product $product, RestoreProduct $restore, ShowProduct $show): JsonResponse
    {
        return response()->json(['data' => new ProductResource($show->handle($restore->handle($product)))]);
    }
}
