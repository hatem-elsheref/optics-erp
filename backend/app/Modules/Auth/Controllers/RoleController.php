<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\DeleteRole;
use App\Modules\Auth\Actions\SaveRole;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Queries\ListRoles;
use App\Modules\Auth\Requests\DeleteRoleRequest;
use App\Modules\Auth\Requests\ListRolesRequest;
use App\Modules\Auth\Requests\StoreRoleRequest;
use App\Modules\Auth\Requests\UpdateRoleRequest;
use App\Modules\Auth\Requests\ViewRoleRequest;
use App\Modules\Auth\Resources\RoleResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class RoleController extends Controller
{
    public function index(ListRolesRequest $request, ListRoles $listRoles): JsonResponse
    {
        $page = $listRoles->handle($request->validated('q'), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, RoleResource::class);
    }

    public function show(ViewRoleRequest $request, Role $role): JsonResponse
    {
        return response()->json(['data' => new RoleResource($role)]);
    }

    public function store(StoreRoleRequest $request, SaveRole $saveRole): JsonResponse
    {
        $role = $saveRole->handle($request->roleData(), $request->user());

        return response()->json(['data' => new RoleResource($role)], 201);
    }

    public function update(UpdateRoleRequest $request, Role $role, SaveRole $saveRole): JsonResponse
    {
        $role = $saveRole->handle($request->roleData(), $request->user(), $role);

        return response()->json(['data' => new RoleResource($role)]);
    }

    public function destroy(DeleteRoleRequest $request, Role $role, DeleteRole $deleteRole): Response
    {
        $deleteRole->handle($role, $request->user());

        return response()->noContent();
    }
}
