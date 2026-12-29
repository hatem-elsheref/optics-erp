<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\CreateBrand;
use App\Modules\Catalog\Actions\UpdateBrandKinds;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Queries\ListBrands;
use App\Modules\Catalog\Requests\ListBrandsRequest;
use App\Modules\Catalog\Requests\StoreBrandRequest;
use App\Modules\Catalog\Requests\UpdateBrandKindsRequest;
use App\Modules\Catalog\Resources\BrandWithKindsResource;
use Illuminate\Http\JsonResponse;

final class BrandController extends Controller
{
    public function index(ListBrandsRequest $request, ListBrands $listBrands): JsonResponse
    {
        $brands = $listBrands->handle($request->validated('q'), $request->kind());

        return response()->json(['data' => BrandWithKindsResource::collection($brands)->resolve($request)]);
    }

    public function store(StoreBrandRequest $request, CreateBrand $createBrand): JsonResponse
    {
        return response()->json(['data' => new BrandWithKindsResource($createBrand->handle($request->brandData()))], 201);
    }

    public function update(UpdateBrandKindsRequest $request, Brand $brand, UpdateBrandKinds $updateKinds): JsonResponse
    {
        return response()->json(['data' => new BrandWithKindsResource($updateKinds->handle($brand, $request->kindsData()))]);
    }
}
