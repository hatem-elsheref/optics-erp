<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Database\Seeder;
use RuntimeException;

/** Fails a tenant's setup after its database exists. */
final class ExplodingSeeder extends Seeder
{
    public function run(): void
    {
        throw new RuntimeException('boom');
    }
}
