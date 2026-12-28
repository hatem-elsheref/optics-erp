<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests\Concerns;

use App\Shared\Text\ArabicSearch;
use Closure;

trait ValidatesCatalogName
{
    /** A name of nothing but tatweel and harakat is no name. */
    private static function written(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (is_string($value) && ArabicSearch::normalise($value) === '') {
                $fail('required');
            }
        };
    }
}
