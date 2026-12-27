<?php

declare(strict_types=1);

namespace App\Modules\Audit\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Audit\Requests\ListAuditEventsRequest;
use App\Modules\Audit\Resources\AuditCsv;
use App\Shared\Http\CsvDownload;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The trail, under the same filters and visibility, as a file. Reading it out writes no audit event of its own. */
final class ExportAuditEventsController extends Controller
{
    public function __invoke(ListAuditEventsRequest $request, SearchAuditEvents $searchAuditEvents): StreamedResponse
    {
        $viewer = $request->user();
        $csv = new AuditCsv($viewer->locale, $searchAuditEvents->branchNames($viewer));

        return CsvDownload::of('audit', $csv->headers(), $searchAuditEvents->matching($viewer, $request->filters()), $csv->row(...));
    }
}
