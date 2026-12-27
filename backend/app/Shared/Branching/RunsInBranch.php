<?php

declare(strict_types=1);

namespace App\Shared\Branching;

use App\Modules\Branches\Models\Branch;
use Closure;

/**
 * Job middleware: `return [new RunsInBranch($this->branchId)];`. The job carries the id, taken when it was dispatched.
 */
final class RunsInBranch
{
    public function __construct(public readonly string $branchId) {}

    public function handle(object $job, Closure $next): mixed
    {
        $current = app(CurrentBranch::class);
        // A job run in the caller's process (sync queue) must not take away the caller's branch.
        $previous = $current->has() ? $current->get() : null;

        $current->set(Branch::query()->findOrFail($this->branchId));

        try {
            return $next($job);
        } finally {
            $previous === null ? $current->clear() : $current->set($previous);
        }
    }
}
