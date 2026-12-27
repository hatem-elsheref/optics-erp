<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Actions\SavePreferences;
use App\Modules\Auth\Requests\UpdatePreferencesRequest;
use App\Modules\Auth\Resources\MeResource;
use Illuminate\Http\JsonResponse;

final class PreferencesController extends Controller
{
    public function __invoke(UpdatePreferencesRequest $request, SavePreferences $savePreferences): JsonResponse
    {
        $user = $savePreferences->handle($request->user(), $request->preferences());

        return response()->json(['data' => new MeResource($user)]);
    }
}
