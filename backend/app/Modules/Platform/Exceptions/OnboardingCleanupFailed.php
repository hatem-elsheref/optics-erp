<?php

declare(strict_types=1);

namespace App\Modules\Platform\Exceptions;

use RuntimeException;

/** Onboarding failed (the previous exception) and what it had made could not be removed (the message). */
final class OnboardingCleanupFailed extends RuntimeException {}
