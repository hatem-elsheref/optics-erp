<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Requests\ListRolesRequest;
use Illuminate\Http\JsonResponse;

final class PermissionCatalogueController extends Controller
{
    public function __invoke(ListRolesRequest $request): JsonResponse
    {
        return response()->json(['data' => Permissions::GROUPS]);
    }
}
