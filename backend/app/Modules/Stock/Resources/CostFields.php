<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Stock\Models\StockLevel;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;

/** Cost keys are left out, not sent as null, for whoever may not see costs. */
trait CostFields
{
    /**
     * @param  array<string, mixed>  $fields
     * @return array<string, mixed> the fields with `costs.view`, else nothing
     */
    private function costs(Request $request, array $fields): array
    {
        return $request->user()?->can('viewCosts', StockLevel::class) === true ? $fields : [];
    }

    /** What that many are worth at that average, to two places. */
    private static function value(int $quantity, string $average): string
    {
        return (string) BigDecimal::of($average)->multipliedBy($quantity)->toScale(2, RoundingMode::HalfUp);
    }
}
