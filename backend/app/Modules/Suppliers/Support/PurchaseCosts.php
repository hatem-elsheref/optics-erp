<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Closure;
use Illuminate\Http\Request;

/** Purchase costs: left out, not sent as null, without `purchases.manage` or `costs.view`. */
final class PurchaseCosts
{
    /**
     * @param  Closure(): array<string, string>  $fields
     * @return array<string, string>
     */
    public static function for(Request $request, Closure $fields): array
    {
        return $request->user()?->can('viewCosts', GoodsReceipt::class) === true ? $fields() : [];
    }

    /** A sum of 4-place costs as money, half up. */
    public static function money(string $value): string
    {
        return (string) BigDecimal::of($value)->toScale(2, RoundingMode::HalfUp);
    }
}
