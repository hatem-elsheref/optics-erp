<?php

declare(strict_types=1);

namespace App\Shared\Database;

use LogicException;

/**
 * For records kept exactly as they were written: once inserted, the model can neither change nor remove them.
 * A query-builder update() or delete() bypasses model events, so never use one on these tables.
 */
trait Immutable
{
    public static function bootImmutable(): void
    {
        static::updating(static fn () => throw new LogicException('immutable'));
        static::deleting(static fn () => throw new LogicException('immutable'));
    }
}
