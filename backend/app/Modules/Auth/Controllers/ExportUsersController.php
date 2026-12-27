<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Queries\ListUsers;
use App\Modules\Auth\Requests\ListUsersRequest;
use App\Modules\Auth\Resources\UserCsv;
use App\Shared\Http\CsvDownload;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The staff list, under the same filters and reach, as a file. */
final class ExportUsersController extends Controller
{
    public function __invoke(ListUsersRequest $request, ListUsers $listUsers): StreamedResponse
    {
        $csv = new UserCsv($request->user()->locale);

        return CsvDownload::of('users', $csv->headers(), $listUsers->matching($request->user(), $request->filters()), $csv->row(...));
    }
}
