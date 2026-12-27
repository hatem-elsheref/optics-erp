<?php

declare(strict_types=1);

namespace App\Modules\Branches\Support;

use Illuminate\Support\Str;

/** What a branch's fields may look like, wherever they come from: the API or the platform CLI. */
final class BranchRules
{
    /** Stored uppercase, so it is checked uppercase. */
    public static function normaliseCode(string $code): string
    {
        return Str::upper($code);
    }

    /**
     * Goes into document numbers: letters, digits, dashes and underscores.
     *
     * @return list<string>
     */
    public static function code(): array
    {
        return ['required', 'string', 'max:16', 'alpha_dash:ascii'];
    }

    /** @return list<string> */
    public static function name(): array
    {
        return ['required', 'string', 'max:255'];
    }
}
