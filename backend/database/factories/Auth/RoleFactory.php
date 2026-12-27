<?php

declare(strict_types=1);

namespace Database\Factories\Auth;

use App\Modules\Auth\Models\Role;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Role> */
final class RoleFactory extends Factory
{
    protected $model = Role::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'slug' => fake()->unique()->slug(3),
            'name' => fake()->jobTitle(),
            'permissions' => [],
            'is_system' => false,
        ];
    }
}
