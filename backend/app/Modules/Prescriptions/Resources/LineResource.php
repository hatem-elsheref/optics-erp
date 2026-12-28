<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Resources;

use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Prescriptions\Support\OpticalRules;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One eye's values. Optical values are fixed-decimal strings ("-2.25", "0.00", "31.5"), never JSON numbers.
 *
 * @property-read PrescriptionLine $resource
 */
final class LineResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $line = $this->resource;

        return [
            'id' => $line->id,
            'eye' => $line->eye->value,
            'kind' => $line->kind->value,
            'sph' => OpticalRules::format($line->sph),
            'cyl' => OpticalRules::format($line->cyl),
            'axis' => $line->axis,
            'add' => OpticalRules::format($line->add),
            'prism' => OpticalRules::format($line->prism),
            'prism_base' => $line->prism_base?->value,
            'va' => $line->va,
            'pd' => OpticalRules::format($line->pd),
            'height' => OpticalRules::format($line->height),
            'bc' => OpticalRules::format($line->bc),
            'dia' => OpticalRules::format($line->dia),
            'brand' => $line->brand,
        ];
    }
}
