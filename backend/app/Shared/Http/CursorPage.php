<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;

/** How every list answers: {data, meta: {per_page, next_cursor, prev_cursor}}. The client sends a cursor back as ?cursor=. */
final class CursorPage
{
    /**
     * @param  CursorPaginator<array-key, mixed>  $page
     * @param  class-string<JsonResource>  $resource
     */
    public static function response(CursorPaginator $page, string $resource): JsonResponse
    {
        return new JsonResponse([
            'data' => $resource::collection($page->items())->resolve(),
            'meta' => [
                'per_page' => $page->perPage(),
                'next_cursor' => $page->nextCursor()?->encode(),
                'prev_cursor' => $page->previousCursor()?->encode(),
            ],
        ]);
    }
}
