<?php

declare(strict_types=1);

namespace App\Modules\Sales\Models;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Sales\Enums\InvoiceLineType;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * A line of a sales invoice, written with it when posted. Afterwards only `returned_quantity` changes (returns); none
 * is ever removed. Amounts include VAT; `unit_cost` is hidden from whoever lacks `costs.view`.
 *
 * @property string $id
 * @property string $sales_invoice_id
 * @property InvoiceLineType $type
 * @property string|null $variant_id a product line's
 * @property string|null $product_id a lens order's (part B)
 * @property string $description the service, or the product's name as sold
 * @property int $quantity
 * @property string $unit_price VAT included
 * @property bool $price_overridden
 * @property string $discount_share
 * @property string $net_total unit_price × quantity − discount_share
 * @property string $vat_rate
 * @property string $vat inside net_total
 * @property string|null $unit_cost stocked lines: the branch's average when sold
 * @property int $returned_quantity
 * @property-read SalesInvoice $invoice
 * @property-read ProductVariant|null $variant
 * @property-read Product|null $product
 */
final class SalesInvoiceLine extends Model
{
    use HasUlids;

    public $timestamps = false;

    protected $fillable = [
        'type', 'variant_id', 'product_id', 'description', 'quantity', 'unit_price', 'price_overridden', 'discount_share',
        'net_total', 'vat_rate', 'vat', 'unit_cost', 'returned_quantity',
    ];

    /** @var array<string, mixed> */
    protected $attributes = ['returned_quantity' => 0, 'price_overridden' => false];

    /** @return BelongsTo<SalesInvoice, $this> */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(SalesInvoice::class, 'sales_invoice_id');
    }

    /** @return BelongsTo<ProductVariant, $this> */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    protected static function booted(): void
    {
        self::updating(static function (self $line): void {
            if (array_keys($line->getDirty()) !== ['returned_quantity']) {
                throw new LogicException('immutable');
            }
        });
        self::deleting(static fn () => throw new LogicException('immutable'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'type' => InvoiceLineType::class,
            'quantity' => 'integer',
            'unit_price' => 'decimal:2',
            'price_overridden' => 'boolean',
            'discount_share' => 'decimal:2',
            'net_total' => 'decimal:2',
            'vat_rate' => 'decimal:2',
            'vat' => 'decimal:2',
            'unit_cost' => 'decimal:4',
            'returned_quantity' => 'integer',
        ];
    }
}
