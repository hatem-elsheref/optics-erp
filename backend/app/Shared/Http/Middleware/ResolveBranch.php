<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * For branch-scoped routes, after authentication: the branch named by X-Branch-Id becomes the current one.
 * bootstrap/app.php sorts it ahead of route-model binding, so bound branch-owned models are already filtered.
 * `branch:optional` lets a request without the header through with no current branch; a header sent is checked the same.
 */
final class ResolveBranch
{
    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next, string $mode = 'required'): Response
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        $id = (string) $request->header('X-Branch-Id');

        if ($id === '' && $mode === 'optional') {
            return $next($request);
        }

        if ($id === '') {
            ApiError::make('branch', 'branch_required');
        }

        $branch = Branch::query()->where('is_active', true)->find($id) ?? ApiError::make('branch', 'branch_unknown');

        // Asked of the database on every request: access taken away ends with the next one.
        if (! $user->canReachBranch($branch->id)) {
            ApiError::make('branch', 'branch_forbidden', status: 403);
        }

        app(CurrentBranch::class)->set($branch);

        return $next($request);
    }

    public function terminate(): void
    {
        app(CurrentBranch::class)->clear();
    }
}
