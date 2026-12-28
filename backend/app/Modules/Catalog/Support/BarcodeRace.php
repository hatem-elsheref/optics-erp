<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use Closure;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * A barcode is checked, then written: another product's write can take it in between. The write (a whole transaction)
 * is run once more, and then sees the other one.
 */
final class BarcodeRace
{
    /**
     * @template T
     *
     * @param  Closure(): T  $write
     * @return T
     */
    public static function retry(Closure $write): mixed
    {
        try {
            return $write();
        } catch (UniqueConstraintViolationException) {
            return $write();
        }
    }
}
