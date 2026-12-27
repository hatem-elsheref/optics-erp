<?php

declare(strict_types=1);

namespace Database\Factories\Auth;

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<User> */
final class UserFactory extends Factory
{
    protected $model = User::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'phone' => '+2010'.fake()->unique()->numerify('########'),
            'username' => 'user'.fake()->unique()->numerify('########'),
            'password' => 'password',
            'role_id' => Role::factory(),
        ];
    }

    /** With the tenant's owner role, made here if the tenant was not seeded. */
    public function owner(): static
    {
        return $this->state(fn (): array => [
            'role_id' => Role::query()->firstOrCreate(
                ['slug' => 'owner'],
                ['name' => 'المدير', 'permissions' => ['*'], 'is_system' => true],
            )->id,
        ]);
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
