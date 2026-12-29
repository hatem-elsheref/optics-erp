<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Illuminate\Foundation\Http\FormRequest;

/** Deleting a draft or posting one: no body. */
final class ManageReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
