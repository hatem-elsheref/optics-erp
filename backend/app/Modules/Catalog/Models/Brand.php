<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Models;

use App\Modules\Catalog\Enums\ProductKind;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * A product's maker, shop-wide. Archived, never deleted. `name_search` follows `name` on every model save and is unique:
 * names that only differ in how Arabic is written are one brand. The product kinds it is for are rows of `brand_kinds`
 * (at least one), written only by CreateBrand and UpdateBrandKinds; a product's brand must be for its kind.
 *
 * @property string $id
 * @property string $name
 * @property string $name_search
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property string|null $kinds_list with `withKinds()`: its kinds, comma separated
 */
final class Brand extends Model
{
    use HasUlids;

    protected $fillable = ['name', 'archived_at'];

    /**
     * Adds `kinds_list`, read in the same query (one index range per row).
     *
     * @param  Builder<self>  $query
     */
    public function scopeWithKinds(Builder $query): void
    {
        if ($query->getQuery()->columns === null) {
            $query->select('brands.*');
        }

        $query->selectSub(
            DB::table('brand_kinds')->whereColumn('brand_kinds.brand_id', 'brands.id')->selectRaw("group_concat(kind separator ',')"),
            'kinds_list',
        );
    }

    /**
     * The kinds of `kinds_list`, in ProductKind's order.
     *
     * @return list<string>
     */
    public function kinds(): array
    {
        $listed = explode(',', $this->kinds_list ?? '');

        return array_values(array_filter(array_column(ProductKind::cases(), 'value'), fn (string $kind) => in_array($kind, $listed, true)));
    }

    /** Whether a product of this kind may carry the brand. */
    public static function isFor(string $brandId, ProductKind $kind): bool
    {
        return DB::table('brand_kinds')->where('brand_id', $brandId)->where('kind', $kind->value)->exists();
    }

    protected static function booted(): void
    {
        self::saving(function (self $brand): void {
            if ($brand->isDirty('name')) {
                $brand->name_search = ArabicSearch::normalise($brand->name);
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'archived_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
