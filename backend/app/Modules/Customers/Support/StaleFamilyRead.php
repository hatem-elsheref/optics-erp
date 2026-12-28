<?php

declare(strict_types=1);

namespace App\Modules\Customers\Support;

use App\Shared\Http\ApiError;
use Closure;
use RuntimeException;

/**
 * What a family write read before its transaction no longer matches the rows it then locked. Thrown inside the
 * transaction to roll it back; `retry()` starts a new transaction (a fresh snapshot) up to 3 times, then answers 409
 * `try_again`. Never re-read inside the same transaction: under REPEATABLE READ a plain read keeps its first snapshot.
 */
final class StaleFamilyRead extends RuntimeException
{
    public const TRIES = 3;

    /**
     * @template T
     *
     * @param  Closure(): T  $attempt  reads what it needs, then runs its own transaction
     * @return T
     */
    public static function retry(Closure $attempt, string $field): mixed
    {
        for ($try = 1; $try <= self::TRIES; $try++) {
            try {
                return $attempt();
            } catch (StaleFamilyRead) {
                // Rolled back; read again in a new transaction.
            }
        }

        ApiError::make($field, 'try_again', status: 409);
    }
}
