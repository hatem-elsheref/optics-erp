<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\CreateProduct;
use App\Modules\Catalog\Actions\UpdateProduct;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Queries\SearchProducts;
use App\Modules\Catalog\Queries\ShowProduct;
use App\Modules\Catalog\Requests\ListProductsRequest;
use App\Modules\Catalog\Requests\StoreProductRequest;
use App\Modules\Catalog\Requests\UpdateProductRequest;
use App\Modules\Catalog\Requests\ViewProductRequest;
use App\Modules\Catalog\Resources\ProductListResource;
use App\Modules\Catalog\Resources\ProductResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class ProductController extends Controller
{
    public function index(ListProductsRequest $request, SearchProducts $searchProducts): JsonResponse
    {
        $page = $searchProducts->handle($request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, ProductListResource::class);
    }

    public function show(ViewProductRequest $request, Product $product, ShowProduct $showProduct): JsonResponse
    {
        return response()->json(['data' => new ProductResource($showProduct->handle($product))]);
    }

    public function store(StoreProductRequest $request, CreateProduct $createProduct, ShowProduct $showProduct): JsonResponse
    {
        $product = $createProduct->handle($request->productData());

        return response()->json(['data' => new ProductResource($showProduct->handle($product))], 201);
    }

    public function update(
        UpdateProductRequest $request,
        Product $product,
        UpdateProduct $updateProduct,
        ShowProduct $showProduct,
    ): JsonResponse {
        $product = $updateProduct->handle($product, $request->productData());

        return response()->json(['data' => new ProductResource($showProduct->handle($product))]);
    }
}
