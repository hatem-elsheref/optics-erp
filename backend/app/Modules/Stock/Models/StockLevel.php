<?php

declare(strict_types=1);

namespace App\Modules\Stock\Models;

use App\Shared\Branching\BelongsToBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * What a branch holds of a variant, at its average cost; one row per branch and variant, made by the first movement.
 * `quantity` and `avg_cost` are MoveStock's alone.
 *
 * @property string $branch_id
 * @property string $variant_id
 * @property int $quantity never below zero
 * @property string $avg_cost
 * @property int|null $reorder_point null: the variant's, else the product's
 * @property CarbonImmutable|null $updated_at
 */
final class StockLevel extends Model
{
    use BelongsToBranch;

    public const CREATED_AT = null;

    public $incrementing = false;

    protected $primaryKey = 'variant_id';

    protected $keyType = 'string';

    protected $fillable = ['quantity', 'avg_cost', 'reorder_point'];

    /**
     * The key is (branch_id, variant_id), and a save looks past the branch scope: without this it would write the
     * variant's row in every branch.
     *
     * @param  Builder<static>  $query
     * @return Builder<static>
     */
    protected function setKeysForSaveQuery($query): Builder
    {
        parent::setKeysForSaveQuery($query);

        return $query->where('branch_id', $this->getOriginal('branch_id'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'avg_cost' => 'decimal:4',
            'reorder_point' => 'integer',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
