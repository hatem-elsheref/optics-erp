<?php

declare(strict_types=1);

namespace App\Modules\Platform\Data;

final readonly class OnboardingResult
{
    /** @param  string|null  $ownerPassword  null when the shop was already onboarded */
    public function __construct(
        public string $url,
        public ?string $ownerPassword,
    ) {}
}
