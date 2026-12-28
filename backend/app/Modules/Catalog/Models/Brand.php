<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Models;

use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

/**
 * A product's maker, shop-wide. Archived, never deleted. `name_search` follows `name` on every model save and is unique:
 * names that only differ in how Arabic is written are one brand.
 *
 * @property string $id
 * @property string $name
 * @property string $name_search
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
final class Brand extends Model
{
    use HasUlids;

    protected $fillable = ['name', 'archived_at'];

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
