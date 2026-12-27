<?php

declare(strict_types=1);

namespace Tests\Support;

/**
 * Add to a test file with uses() to turn off UsesTenant's transaction: needed for secondTenant() and for tests
 * that read through a second database connection. Such tests remove the rows they write.
 */
trait WithoutTenantTransaction {}
