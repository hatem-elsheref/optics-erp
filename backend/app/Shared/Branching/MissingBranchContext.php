<?php

declare(strict_types=1);

namespace App\Shared\Branching;

use RuntimeException;

/**
 * Branch-owned data was touched without a current branch. A programming error: there is no "all branches" fallback.
 */
final class MissingBranchContext extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('No current branch is set.');
    }
}
