<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Dashboard\Queries\GetDashboard;
use App\Modules\Dashboard\Requests\ViewDashboardRequest;
use App\Modules\Dashboard\Resources\DashboardResource;
use Illuminate\Http\JsonResponse;

final class DashboardController extends Controller
{
    public function __invoke(ViewDashboardRequest $request, GetDashboard $getDashboard): JsonResponse
    {
        return DashboardResource::make($getDashboard->handle($request->user()))->response();
    }
}
