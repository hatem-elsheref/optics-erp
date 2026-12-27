<?php

declare(strict_types=1);

namespace App\Modules\Platform\Exceptions;

use RuntimeException;

/** The name or domain cannot be used. Nothing was changed. */
final class OnboardingRefused extends RuntimeException {}
