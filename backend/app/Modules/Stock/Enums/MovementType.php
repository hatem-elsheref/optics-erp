<?php

declare(strict_types=1);

namespace App\Modules\Stock\Enums;

enum MovementType: string
{
    case Opening = 'opening';
    case Receipt = 'receipt';
    case SupplierReturn = 'supplier_return';
    case AdjustmentIn = 'adjustment_in';
    case AdjustmentOut = 'adjustment_out';
    case Damaged = 'damaged';
    case ReceiptVoid = 'receipt_void';
    /** Leaves the sending branch at its average. */
    case TransferOut = 'transfer_out';
    /** Arrives at the receiving branch at the cost it left at. */
    case TransferIn = 'transfer_in';
    /** A cancelled transfer's goods back in the sending branch, at the cost they left at. */
    case TransferCancel = 'transfer_cancel';
    /** Sold to a customer, at the branch's average (the invoice line keeps it as its cost). */
    case Sale = 'sale';
    /** Brought back by a customer, at the cost the invoice line was sold at. */
    case SaleReturn = 'sale_return';

    /** True when it adds stock. */
    public function isInbound(): bool
    {
        return match ($this) {
            self::Opening, self::Receipt, self::AdjustmentIn, self::TransferIn, self::TransferCancel, self::SaleReturn => true,
            self::SupplierReturn, self::AdjustmentOut, self::Damaged, self::ReceiptVoid, self::TransferOut, self::Sale => false,
        };
    }

    /**
     * True when an archived variant or product may still move this way: whatever goes out, and goods that already
     * belonged to the shop coming back from a transfer (spec §17.3) or from a customer who bought them. Nothing new
     * comes into something archived.
     */
    public function takesArchived(): bool
    {
        return ! $this->isInbound() || in_array($this, [self::TransferIn, self::TransferCancel, self::SaleReturn], true);
    }

    /** Comes in at a cost of its own (what was paid, or what it left another branch at), which must be given. */
    public function needsCost(): bool
    {
        return match ($this) {
            self::Opening, self::Receipt, self::TransferIn, self::TransferCancel, self::SaleReturn => true,
            default => false,
        };
    }
}
