<?php

declare(strict_types=1);

namespace App\Modules\Branches\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branches\Actions\CreateBranch;
use App\Modules\Branches\Actions\UpdateBranch;
use App\Modules\Branches\Models\Branch;
use App\Modules\Branches\Queries\ListBranches;
use App\Modules\Branches\Requests\ListBranchesRequest;
use App\Modules\Branches\Requests\StoreBranchRequest;
use App\Modules\Branches\Requests\UpdateBranchRequest;
use App\Modules\Branches\Requests\ViewBranchRequest;
use App\Modules\Branches\Resources\BranchResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class BranchController extends Controller
{
    public function index(ListBranchesRequest $request, ListBranches $listBranches): JsonResponse
    {
        $page = $listBranches->handle($request->user(), $request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, BranchResource::class);
    }

    public function show(ViewBranchRequest $request, Branch $branch): JsonResponse
    {
        return response()->json(['data' => new BranchResource($branch)]);
    }

    public function store(StoreBranchRequest $request, CreateBranch $createBranch): JsonResponse
    {
        return response()->json(['data' => new BranchResource($createBranch->handle($request->branchData()))], 201);
    }

    public function update(UpdateBranchRequest $request, Branch $branch, UpdateBranch $updateBranch): JsonResponse
    {
        return response()->json(['data' => new BranchResource($updateBranch->handle($branch, $request->branchData()))]);
    }
}
