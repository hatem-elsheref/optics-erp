<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Data\FamilyMemberData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Requests\Concerns\ValidatesCustomerInput;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Adds someone to the customer's family: an existing customer by `customer_id`, else a new one from the customer fields. */
final class AddFamilyMemberRequest extends FormRequest
{
    use ValidatesCustomerInput {
        rules as customerRules;
    }

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('customer'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $relationship = ['relationship' => ['required', Rule::in(Relationship::members())]];

        if ($this->attaching()) {
            return [
                ...$relationship,
                'customer_id' => ['required', 'string', Rule::exists('customers', 'id')],
                'move' => ['boolean'],
            ];
        }

        return [...$this->customerRules(), ...$relationship];
    }

    public function familyMemberData(): FamilyMemberData
    {
        $relationship = Relationship::from($this->validated('relationship'));

        if ($this->attaching()) {
            return new FamilyMemberData(
                relationship: $relationship,
                customerId: $this->validated('customer_id'),
                move: (bool) $this->validated('move', false),
            );
        }

        return new FamilyMemberData(relationship: $relationship, customer: $this->customerData());
    }

    protected function partial(): bool
    {
        return false;
    }

    private function attaching(): bool
    {
        return $this->has('customer_id');
    }
}
