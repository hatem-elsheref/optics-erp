<?php

declare(strict_types=1);

namespace App\Modules\Platform\Data;

/** A new shop as the operator describes it, already validated and normalised. */
final readonly class OnboardingData
{
    /**
     * @param  string  $name  the tenant id
     * @param  string|null  $domain  null for <name>.<base domain>
     * @param  string  $ownerPhone  E.164
     * @param  string  $branchCode  uppercase
     */
    public function __construct(
        public string $name,
        public ?string $domain,
        public string $ownerName,
        public string $ownerPhone,
        public ?string $ownerUsername,
        public string $branchName,
        public string $branchCode,
        public int $trialDays,
        public int $maxBranches,
        public int $maxUsers,
    ) {}
}
