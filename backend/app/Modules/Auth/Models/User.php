<?php

declare(strict_types=1);

namespace App\Modules\Auth\Models;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Database\Factories\Auth\UserFactory;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;

/**
 * Staff who sign in, with a phone number or a username.
 *
 * @property string $id
 * @property string $name
 * @property string|null $phone
 * @property string|null $username
 * @property string $password
 * @property string $role_id
 * @property list<string> $permissions_grant
 * @property list<string> $permissions_deny
 * @property bool $is_active
 * @property bool $must_change_password
 * @property string $locale
 * @property CarbonImmutable|null $last_login_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Role $role
 * @property-read PasswordResetRequest|null $pendingPasswordRequest
 */
final class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory;

    use HasUlids;

    protected $fillable = [
        'name',
        'phone',
        'username',
        'password',
        'role_id',
        'permissions_grant',
        'permissions_deny',
        'is_active',
        'must_change_password',
        'locale',
        'last_login_at',
    ];

    protected $hidden = ['password', 'remember_token'];

    /** @var array<string, mixed> */
    protected $attributes = [
        'permissions_grant' => '[]',
        'permissions_deny' => '[]',
        'is_active' => true,
        'must_change_password' => false,
        'locale' => 'ar',
    ];

    /** @var list<string>|null */
    private ?array $permissionMemo = null;

    protected static function booted(): void
    {
        self::saved(static function (User $user): void {
            if ($user->wasRecentlyCreated || $user->wasChanged(['role_id', 'permissions_grant', 'permissions_deny'])) {
                $user->refreshPermissions();
            }
        });
    }

    /** @return BelongsTo<Role, $this> */
    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    /** @return HasOne<PasswordResetRequest, $this> */
    public function pendingPasswordRequest(): HasOne
    {
        return $this->hasOne(PasswordResetRequest::class)->where('status', PasswordRequestStatus::Pending);
    }

    /** @return BelongsToMany<Branch, $this> */
    public function branches(): BelongsToMany
    {
        return $this->belongsToMany(Branch::class);
    }

    /**
     * The role's permissions, plus those given to this person, minus those taken from them.
     * Worked out once per instance: saving or refreshing the user starts over, a change to the role itself does not.
     *
     * @return list<string>
     */
    public function permissions(): array
    {
        return $this->permissionMemo ??= Permissions::effective(
            $this->role->permissions,
            $this->permissions_grant,
            $this->permissions_deny,
        );
    }

    public function refreshPermissions(): static
    {
        $this->permissionMemo = null;
        $this->unsetRelation('role');

        return $this;
    }

    public function refresh(): static
    {
        parent::refresh();
        $this->refreshPermissions();

        return $this;
    }

    public function hasPermission(string $permission): bool
    {
        return in_array($permission, $this->permissions(), true);
    }

    public function seesAllBranches(): bool
    {
        return $this->hasPermission('branches.all');
    }

    /**
     * Every branch this person is assigned to, switched off ones included.
     *
     * @return list<string>
     */
    public function assignedBranchIds(): array
    {
        return array_values($this->branches()->orderBy('branches.id')->pluck('branches.id')->all());
    }

    /**
     * The active branches this person can work in.
     *
     * @return list<string>
     */
    public function allowedBranchIds(): array
    {
        $branches = $this->seesAllBranches() ? Branch::query() : $this->branches();

        return array_values($branches->where('branches.is_active', true)->orderBy('branches.id')->pluck('branches.id')->all());
    }

    public function canReachBranch(string $branchId): bool
    {
        return in_array($branchId, $this->allowedBranchIds(), true);
    }

    /** The owner is whoever holds the system role (slug `owner`). */
    public function isOwner(): bool
    {
        return $this->role->is_system;
    }

    protected static function newFactory(): UserFactory
    {
        return UserFactory::new();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'permissions_grant' => 'array',
            'permissions_deny' => 'array',
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'last_login_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
