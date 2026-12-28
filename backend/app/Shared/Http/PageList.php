<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Validation\Rule;

/**
 * How every list is paged: ?page= and ?per_page= in, {data, meta: {current_page, per_page, total, last_page, from, to}}
 * out. The query calls paginate(), which counts under its own filters and reach.
 */
final class PageList
{
    public const SIZES = [10, 15, 25, 50, 100];

    public const DEFAULT_SIZE = 15;

    /** Far past any real list, and keeps the offset a number the database takes. */
    private const MAX_PAGE = 1_000_000_000;

    /** @return array<string, list<mixed>> */
    public static function rules(): array
    {
        return [
            'page' => ['nullable', 'integer', 'min:1', 'max:'.self::MAX_PAGE],
            'per_page' => ['nullable', 'integer', Rule::in(self::SIZES)],
        ];
    }

    /**
     * A page past the last one has no rows, and null `from` and `to`.
     *
     * @template TModel of Model
     *
     * @param  LengthAwarePaginator<int, TModel>  $page
     * @param  class-string<JsonResource>  $resource
     * @param  array<string, mixed>  $meta  what the list says beside its paging
     */
    public static function response(LengthAwarePaginator $page, string $resource, array $meta = []): JsonResponse
    {
        return response()->json([
            'data' => $resource::collection($page->items())->resolve(request()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'last_page' => $page->lastPage(),
                'from' => $page->firstItem(),
                'to' => $page->lastItem(),
                ...$meta,
            ],
        ]);
    }
}
