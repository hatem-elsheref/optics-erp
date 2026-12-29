<?php

declare(strict_types=1);

namespace App\Modules\Branches\Models;

use App\Modules\Branches\Enums\BranchKind;
use Carbon\CarbonImmutable;
use Database\Factories\Branches\BranchFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * A branch of the shop. Deactivated, never deleted.
 *
 * @property string $id
 * @property string $code uppercase, used in document numbers
 * @property string $name
 * @property BranchKind $kind
 * @property string|null $phone
 * @property string|null $address
 * @property bool $is_active
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
final class Branch extends Model
{
    /** @use HasFactory<BranchFactory> */
    use HasFactory;

    use HasUlids;

    protected $fillable = ['code', 'name', 'kind', 'phone', 'address', 'is_active'];

    /** @var array<string, mixed> */
    protected $attributes = ['is_active' => true, 'kind' => 'shop'];

    public function isWarehouse(): bool
    {
        return $this->kind === BranchKind::Warehouse;
    }

    /** @return Attribute<string, string> */
    protected function code(): Attribute
    {
        return Attribute::make(set: fn (string $value): string => Str::upper($value));
    }

    protected static function newFactory(): BranchFactory
    {
        return BranchFactory::new();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'kind' => BranchKind::class,
            'is_active' => 'boolean',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
