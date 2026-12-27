<?php

declare(strict_types=1);

namespace App\Modules\Platform;

use Illuminate\Support\ServiceProvider;

final class Provider extends ServiceProvider
{
    // Central (platform) module: routes use the 'central' middleware group on the central domains.
}
