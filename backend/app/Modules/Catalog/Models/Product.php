<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Models;

use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Enums\FrameGender;
use App\Modules\Catalog\Enums\LensDesign;
use App\Modules\Catalog\Enums\LensIndex;
use App\Modules\Catalog\Enums\Material;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Enums\Replacement;
use App\Modules\Catalog\Enums\Rim;
use App\Modules\Catalog\Enums\StockMode;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Something the shop sells, the same in every branch. Archived, never deleted. `price` includes VAT; for a spectacle
 * lens it is the price of a pair, for a contact lens of a box. `name_search` follows `name` on every model save.
 *
 * @property string $id
 * @property string $code
 * @property ProductKind $kind
 * @property string|null $brand_id
 * @property string $name
 * @property string $name_search
 * @property string|null $description
 * @property StockMode $stock_mode
 * @property string $price
 * @property string $vat_rate
 * @property string|null $eta_item_code
 * @property string $unit
 * @property int|null $reorder_point
 * @property Material|null $material
 * @property Rim|null $rim
 * @property FrameGender|null $gender
 * @property LensDesign|null $lens_design
 * @property LensIndex|null $lens_index
 * @property list<string>|null $coatings values of the Coating enum
 * @property Replacement|null $replacement
 * @property int|null $pack_size
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Brand|null $brand
 * @property-read Collection<int, ProductVariant> $variants
 */
final class Product extends Model
{
    use HasUlids;

    protected $fillable = [
        'code', 'kind', 'brand_id', 'name', 'description', 'stock_mode', 'price', 'vat_rate', 'eta_item_code', 'unit',
        'reorder_point', 'material', 'rim', 'gender', 'lens_design', 'lens_index', 'coatings', 'replacement', 'pack_size',
        'archived_at',
    ];

    /** @var array<string, mixed> */
    protected $attributes = ['stock_mode' => 'stocked', 'vat_rate' => '14.00', 'unit' => 'EA'];

    /** @return BelongsTo<Brand, $this> */
    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class);
    }

    /** @return HasMany<ProductVariant, $this> */
    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /** False for a lens ordered from the lab: it has no variants and no stock. */
    public function isStocked(): bool
    {
        return $this->stock_mode === StockMode::Stocked;
    }

    /** Drops what only other kinds have; only a spectacle lens can stay ordered. */
    public function clearOtherKinds(): void
    {
        foreach (array_diff(ProductData::kindFields(), ProductData::fieldsOf($this->kind)) as $field) {
            $this->setAttribute($field, null);
        }

        if ($this->kind !== ProductKind::SpectacleLens) {
            $this->stock_mode = StockMode::Stocked;
        }
    }

    protected static function booted(): void
    {
        self::saving(function (self $product): void {
            if ($product->isDirty('name')) {
                $product->name_search = ArabicSearch::normalise($product->name);
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'kind' => ProductKind::class,
            'stock_mode' => StockMode::class,
            'price' => 'decimal:2',
            'vat_rate' => 'decimal:2',
            'reorder_point' => 'integer',
            'material' => Material::class,
            'rim' => Rim::class,
            'gender' => FrameGender::class,
            'lens_design' => LensDesign::class,
            'lens_index' => LensIndex::class,
            'coatings' => 'array',
            'replacement' => Replacement::class,
            'pack_size' => 'integer',
            'archived_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
