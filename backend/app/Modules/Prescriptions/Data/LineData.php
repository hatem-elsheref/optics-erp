<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Data;

use App\Modules\Prescriptions\Enums\Eye;
use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Enums\PrismBase;

/** One validated line. Optical values are decimal text as sent ("-2.25", "2"); the column fixes the places. */
final readonly class LineData
{
    public function __construct(
        public Eye $eye,
        public LineKind $kind,
        public string $sph,
        public ?string $cyl = null,
        public ?int $axis = null,
        public ?string $add = null,
        public ?string $prism = null,
        public ?PrismBase $prismBase = null,
        public ?string $va = null,
        public ?string $pd = null,
        public ?string $height = null,
        public ?string $bc = null,
        public ?string $dia = null,
        public ?string $brand = null,
    ) {}

    /** @return array<string, mixed> */
    public function attributes(): array
    {
        return [
            'eye' => $this->eye,
            'kind' => $this->kind,
            'sph' => $this->sph,
            'cyl' => $this->cyl,
            'axis' => $this->axis,
            'add' => $this->add,
            'prism' => $this->prism,
            'prism_base' => $this->prismBase,
            'va' => $this->va,
            'pd' => $this->pd,
            'height' => $this->height,
            'bc' => $this->bc,
            'dia' => $this->dia,
            'brand' => $this->brand,
        ];
    }
}
