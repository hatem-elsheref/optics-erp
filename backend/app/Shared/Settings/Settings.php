<?php

declare(strict_types=1);

namespace App\Shared\Settings;

/**
 * Every setting key, its type and default. Read with Setting::get(),
 * write with Setting::set() (tenant settings, behind their Gate ability) or setting:set (platform).
 */
final class Settings
{
    public const APP_NAME = 'app.name';

    public const APP_LANGUAGE = 'app.language';

    /** The most a holder of `sales.discount` may take off an invoice, in percent of its subtotal (decimal string). */
    public const SALES_MAX_DISCOUNT_PERCENT = 'sales.max_discount_percent';

    /**
     * @return array<string, array{
     *     type: 'string'|'int'|'float'|'bool'|'array', default: mixed, editable_by: 'tenant'|'platform', ability?: string
     * }>
     */
    public static function definitions(): array
    {
        return [
            self::APP_NAME => [
                'type' => 'string', 'default' => 'My App',
                'editable_by' => 'tenant', 'ability' => 'manage-settings',
            ],
            // Defaults to the app's language (APP_LOCALE); must be one of blueprint.locales to take effect.
            self::APP_LANGUAGE => [
                'type' => 'string', 'default' => config('app.locale', 'en'),
                'editable_by' => 'tenant', 'ability' => 'manage-settings',
            ],
            self::SALES_MAX_DISCOUNT_PERCENT => [
                'type' => 'string', 'default' => '10',
                'editable_by' => 'tenant', 'ability' => 'manage-settings',
            ],
        ];
    }
}
