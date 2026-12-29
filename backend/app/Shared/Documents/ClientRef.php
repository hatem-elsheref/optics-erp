<?php

declare(strict_types=1);

namespace App\Shared\Documents;

use App\Shared\Http\ApiError;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * Idempotent document writes. The SPA makes one ULID per form (`client_ref`) and sends it with every try; the column is
 * unique per table. A ref already recorded answers with that document when it was the same request (same branch,
 * supplier or destination, and person: `$sameRequest`), else `unique` on `client_ref` — a ref is never reused for
 * something else.
 *
 * The lookup runs before the write's transaction (a retry after a lost answer: no number taken, no lock); two tries in
 * flight at once meet at the unique index, the loser's transaction rolls back whole (its number and moves too) and it
 * answers with the winner's document.
 */
final class ClientRef
{
    /** A validated ref as stored: ULIDs are read in any case, kept lower case (as the ids Laravel makes). */
    public static function from(?string $ref): ?string
    {
        return $ref === null ? null : strtolower($ref);
    }

    /**
     * @template T of Model
     *
     * @param  class-string<T>  $model
     * @param  callable(T): bool  $sameRequest
     * @param  callable(): T  $write
     * @return T the new document (`wasRecentlyCreated`), or the one recorded earlier under the ref
     */
    public static function once(?string $ref, string $model, callable $sameRequest, callable $write): Model
    {
        if ($ref === null) {
            return $write();
        }

        $earlier = self::find($model, $ref);

        if ($earlier !== null) {
            return self::answer($earlier, $sameRequest);
        }

        try {
            return $write();
        } catch (UniqueConstraintViolationException $violation) {
            $earlier = self::find($model, $ref);

            if ($earlier === null) {
                throw $violation;
            }

            return self::answer($earlier, $sameRequest);
        }
    }

    /**
     * @template T of Model
     *
     * @param  class-string<T>  $model
     * @return T|null
     */
    private static function find(string $model, string $ref): ?Model
    {
        // Every branch's: the branch is one of the things compared, never a reason not to find it.
        return $model::query()->withoutGlobalScopes()->where('client_ref', $ref)->first();
    }

    /**
     * @template T of Model
     *
     * @param  T  $earlier
     * @param  callable(T): bool  $sameRequest
     * @return T
     */
    private static function answer(Model $earlier, callable $sameRequest): Model
    {
        if (! $sameRequest($earlier)) {
            ApiError::make('client_ref', 'unique');
        }

        return $earlier;
    }
}
