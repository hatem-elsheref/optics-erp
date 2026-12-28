<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Actions\CreateBrand;
use App\Modules\Catalog\Queries\ListBrands;
use App\Modules\Catalog\Requests\ListBrandsRequest;
use App\Modules\Catalog\Requests\StoreBrandRequest;
use App\Modules\Catalog\Resources\BrandResource;
use Illuminate\Http\JsonResponse;

final class BrandController extends Controller
{
    public function index(ListBrandsRequest $request, ListBrands $listBrands): JsonResponse
    {
        return response()->json(['data' => BrandResource::collection($listBrands->handle($request->validated('q')))->resolve($request)]);
    }

    public function store(StoreBrandRequest $request, CreateBrand $createBrand): JsonResponse
    {
        return response()->json(['data' => new BrandResource($createBrand->handle($request->validated('name')))], 201);
    }
}
