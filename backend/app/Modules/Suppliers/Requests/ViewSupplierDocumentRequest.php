<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** Reading one payment or return, or a supplier's outstanding receipts (paged): part of the account (`suppliers.view`). */
final class ViewSupplierDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return PageList::rules();
    }
}
