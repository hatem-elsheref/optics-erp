<?php

declare(strict_types=1);

namespace Database\Factories\Customers;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Customer> */
final class CustomerFactory extends Factory
{
    protected $model = Customer::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            // Real codes come from the yearly sequence; year 2000 cannot collide with one.
            'code' => 'C-2000-'.fake()->unique()->numerify('######'),
            'name' => fake()->name(),
            'mobile' => '+2011'.fake()->unique()->numerify('########'),
            'created_branch_id' => Branch::factory(),
            'created_by' => User::factory(),
        ];
    }
}
