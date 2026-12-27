<?php

declare(strict_types=1);

namespace App\Modules\Platform;

use App\Modules\Platform\Console\ActivateCommand;
use App\Modules\Platform\Console\LimitsCommand;
use App\Modules\Platform\Console\OnboardCommand;
use App\Modules\Platform\Console\ResetPasswordCommand;
use App\Modules\Platform\Console\SuspendCommand;
use App\Modules\Platform\Console\TenantsCommand;
use Illuminate\Support\ServiceProvider;

final class Provider extends ServiceProvider
{
    // Central (platform) module: routes use the 'central' middleware group on the central domains. Phase 0 has none.
    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            $this->commands([
                OnboardCommand::class,
                TenantsCommand::class,
                SuspendCommand::class,
                ActivateCommand::class,
                LimitsCommand::class,
                ResetPasswordCommand::class,
            ]);
        }
    }
}
