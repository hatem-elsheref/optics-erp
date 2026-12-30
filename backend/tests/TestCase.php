<?php

namespace Tests;

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Tests\Support\ParallelWorker;

abstract class TestCase extends BaseTestCase
{
    public function createApplication(): Application
    {
        $app = parent::createApplication();

        // Laravel runs this hook only under `pest --parallel`, before the test's traits are set up.
        ParallelWorker::register();

        return $app;
    }
}
