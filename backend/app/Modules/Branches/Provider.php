<?php

declare(strict_types=1);

namespace App\Modules\Branches;

use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\ServiceProvider;

final class Provider extends ServiceProvider
{
    public function register(): void
    {
        // Scoped, not singleton: a branch must never carry over to the next request or job.
        $this->app->scoped(CurrentBranch::class);
    }
}
