<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Models;

use App\Modules\Catalog\Enums\BarcodeSource;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One thing on a shelf: a product in one colour and size, one power, or one bottle size. Stock and barcodes hang on it.
 * `signature` (VariantSignature) is unique within the product. Archived, never deleted.
 *
 * @property string $id
 * @property string $product_id
 * @property string $sku
 * @property string|null $barcode
 * @property BarcodeSource|null $barcode_source
 * @property string|null $price null: the product's
 * @property int|null $reorder_point null: the product's
 * @property string|null $color_name
 * @property string|null $color_code
 * @property int|null $eye_size
 * @property int|null $bridge
 * @property int|null $temple
 * @property string|null $sph
 * @property string|null $cyl
 * @property int|null $axis
 * @property string|null $add
 * @property string|null $bc
 * @property string|null $dia
 * @property string|null $variant_label
 * @property string $signature
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Product $product
 */
final class ProductVariant extends Model
{
    use HasUlids;

    protected $fillable = [
        'product_id', 'sku', 'barcode', 'barcode_source', 'price', 'reorder_point', 'color_name', 'color_code', 'eye_size',
        'bridge', 'temple', 'sph', 'cyl', 'axis', 'add', 'bc', 'dia', 'variant_label', 'signature', 'archived_at',
    ];

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** The shelf price, VAT included, with two decimals. */
    public function effectivePrice(): string
    {
        return $this->price ?? $this->product->price;
    }

    /** At or under this many, a branch is running low (unless it sets its own); null: nobody asked to be told. */
    public function effectiveReorderPoint(): ?int
    {
        return $this->reorder_point ?? $this->product->reorder_point;
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'barcode_source' => BarcodeSource::class,
            'price' => 'decimal:2',
            'reorder_point' => 'integer',
            'eye_size' => 'integer',
            'bridge' => 'integer',
            'temple' => 'integer',
            'sph' => 'decimal:2',
            'cyl' => 'decimal:2',
            'axis' => 'integer',
            'add' => 'decimal:2',
            'bc' => 'decimal:2',
            'dia' => 'decimal:1',
            'archived_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
