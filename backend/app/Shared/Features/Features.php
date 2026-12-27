<?php

declare(strict_types=1);

namespace App\Shared\Features;

/**
 * Every feature key lives here, as a constant. Check them with Feature::enabled();
 * change them only with the feature:* console commands (platform admins).
 */
final class Features
{
    /**
     * Every feature key and its default state (per tenant in tenant-saas, for the app in saas).
     *
     * @return array<string, bool>
     */
    public static function defaults(): array
    {
        return [];
    }
}
