<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Models;

use App\Modules\Prescriptions\Enums\Eye;
use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Enums\PrismBase;
use App\Shared\Database\Immutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The values for one eye, for glasses or for contact lenses. Optical values are decimal strings with the column's
 * places ("-2.25"), never floats. Kept as recorded, like its prescription.
 *
 * @property string $id
 * @property string $prescription_id
 * @property Eye $eye
 * @property LineKind $kind
 * @property string $sph
 * @property string|null $cyl
 * @property int|null $axis
 * @property string|null $add
 * @property string|null $prism
 * @property PrismBase|null $prism_base
 * @property string|null $va
 * @property string|null $pd
 * @property string|null $height
 * @property string|null $bc
 * @property string|null $dia
 * @property string|null $brand
 * @property-read Prescription $prescription
 */
final class PrescriptionLine extends Model
{
    use HasUlids;
    use Immutable;

    public $timestamps = false;

    protected $fillable = [
        'eye', 'kind', 'sph', 'cyl', 'axis', 'add', 'prism', 'prism_base', 'va', 'pd', 'height', 'bc', 'dia', 'brand',
    ];

    /** @return BelongsTo<Prescription, $this> */
    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'eye' => Eye::class,
            'kind' => LineKind::class,
            'prism_base' => PrismBase::class,
            'sph' => 'decimal:2',
            'cyl' => 'decimal:2',
            'axis' => 'integer',
            'add' => 'decimal:2',
            'prism' => 'decimal:2',
            'pd' => 'decimal:1',
            'height' => 'decimal:1',
            'bc' => 'decimal:2',
            'dia' => 'decimal:2',
        ];
    }
}
