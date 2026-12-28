<?php

declare(strict_types=1);

namespace App\Modules\Stock;

use Illuminate\Support\ServiceProvider;

/** Stock per branch: levels and the movements that made them. `Actions\MoveStock` is the only writer of both. */
final class Provider extends ServiceProvider {}
