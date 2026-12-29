<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Http\ApiError;

/** Finding a receipt of the current branch (else 404) for a write, and refusing it in the wrong state. */
final class DraftReceipts
{
    /** The draft, its row locked until the transaction ends; posted or void: `not_draft`. */
    public static function lock(string $id): GoodsReceipt
    {
        $receipt = GoodsReceipt::query()->lockForUpdate()->findOrFail($id);
        self::mustBeDraft($receipt);

        return $receipt;
    }

    public static function mustBeDraft(GoodsReceipt $receipt): void
    {
        if ($receipt->status !== ReceiptStatus::Draft) {
            ApiError::make('receipt', 'not_draft');
        }
    }

    /** For a void: a draft is `not_draft`, a void one `already_void`. */
    public static function mustBePosted(GoodsReceipt $receipt): void
    {
        match ($receipt->status) {
            ReceiptStatus::Draft => ApiError::make('receipt', 'not_draft'),
            ReceiptStatus::Void => ApiError::make('receipt', 'already_void'),
            ReceiptStatus::Posted => null,
        };
    }
}
