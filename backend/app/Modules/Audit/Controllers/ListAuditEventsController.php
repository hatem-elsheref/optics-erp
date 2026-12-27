<?php

declare(strict_types=1);

namespace App\Modules\Audit\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Audit\Requests\ListAuditEventsRequest;
use App\Modules\Audit\Resources\AuditEventResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class ListAuditEventsController extends Controller
{
    public function __invoke(ListAuditEventsRequest $request, SearchAuditEvents $searchAuditEvents): JsonResponse
    {
        $page = $searchAuditEvents->handle(
            $request->user(),
            $request->filters(),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($page, AuditEventResource::class);
    }
}
