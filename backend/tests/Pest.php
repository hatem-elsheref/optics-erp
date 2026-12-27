<?php

use Tests\Support\UsesTenant;
use Tests\TestCase;

uses(TestCase::class)->in('Feature');

// Tests of tenant code. Central tests live in tests/Feature/Central, without the trait.
uses(UsesTenant::class)->in('Feature/Tenant');
