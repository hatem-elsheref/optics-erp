<?php

declare(strict_types=1);

namespace Database\Factories\Suppliers;

use App\Modules\Suppliers\Models\Supplier;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Supplier> */
final class SupplierFactory extends Factory
{
    protected $model = Supplier::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            // Real codes are S-000001…; a factory code cannot collide with one.
            'code' => 'SF-'.fake()->unique()->numerify('######'),
            'name' => fake()->company(),
            'mobile' => '+2012'.fake()->unique()->numerify('########'),
        ];
    }
}
