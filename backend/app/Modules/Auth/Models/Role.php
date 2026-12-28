<?php

declare(strict_types=1);

namespace App\Modules\Auth\Models;

use App\Modules\Auth\Data\Permissions;
use Carbon\CarbonImmutable;
use Database\Factories\Auth\RoleFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A named set of permissions given to staff. The owner role holds `*` and is fixed.
 *
 * @property string $id
 * @property string $slug
 * @property string $name
 * @property list<string> $permissions
 * @property bool $is_system
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 */
final class Role extends Model
{
    /** @use HasFactory<RoleFactory> */
    use HasFactory;

    use HasUlids;

    protected $fillable = ['slug', 'name', 'permissions', 'is_system'];

    /** @var array<string, mixed> */
    protected $attributes = ['permissions' => '[]', 'is_system' => false];

    /** @return HasMany<User, $this> */
    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function grants(string $permission): bool
    {
        return in_array(Permissions::ALL, $this->permissions, true) || in_array($permission, $this->permissions, true);
    }

    /**
     * The name in a language: a starter role still under its seeded (Arabic) name in that language's words
     * (`lang/<locale>/roles.php`), any other name as the shop stored it.
     */
    public function nameIn(string $locale): string
    {
        $seeded = array_column(Permissions::starterRoles(), 'name', 'slug')[$this->slug] ?? null;

        return $seeded !== null && $seeded === $this->name ? (string) trans('roles.defaults.'.$this->slug, locale: $locale) : $this->name;
    }

    protected static function newFactory(): RoleFactory
    {
        return RoleFactory::new();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'permissions' => 'array',
            'is_system' => 'boolean',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
