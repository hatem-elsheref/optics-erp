<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Actions\PostReceipt;
use App\Modules\Suppliers\Actions\SaveReceiptDraft;
use App\Modules\Suppliers\Data\ReceiptData;
use App\Modules\Suppliers\Data\ReceiptLineData;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'CONC']);
    $this->user = receiptClerkIn($this->branch);
    $this->supplier = Supplier::factory()->create(['code' => 'S-CONC-R']);
    $this->variant = shelfVariant('V-CONC-R');
    $this->actingAs($this->user);
    app(CurrentBranch::class)->set($this->branch);
    $this->draft = app(SaveReceiptDraft::class)->handle(new ReceiptData(
        $this->supplier->id, null, null, CarbonImmutable::parse('2027-03-01', 'Africa/Cairo'), '0', '0', null,
        [new ReceiptLineData($this->variant->id, 3, '10')],
    ), $this->user)->id;
});

afterEach(function () {
    DB::setDefaultConnection('tenant');
    $receipts = DB::table('goods_receipts')->where('supplier_id', $this->supplier->id)->pluck('id');
    DB::table('audit_events')->whereIn('subject_id', $receipts)->delete();
    DB::table('supplier_variant_prices')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('stock_movements')->where('branch_id', $this->branch->id)->delete();
    DB::table('stock_levels')->where('branch_id', $this->branch->id)->delete();
    DB::table('goods_receipt_lines')->whereIn('goods_receipt_id', $receipts)->delete();
    DB::table('goods_receipts')->whereIn('id', $receipts)->delete();
    DB::table('document_sequences')->where('branch_id', $this->branch->id)->delete();
    DB::table('suppliers')->where('id', $this->supplier->id)->delete();
    DB::table('product_variants')->where('id', $this->variant->id)->delete();
    DB::table('products')->where('id', $this->variant->product_id)->delete();
    DB::table('branch_user')->where('user_id', $this->user->id)->delete();
    DB::table('users')->where('id', $this->user->id)->delete();
    DB::table('roles')->where('id', $this->user->role_id)->delete();
    DB::table('branches')->where('id', $this->branch->id)->delete();
    app(CurrentBranch::class)->clear();
});

function receiptClerkIn(Branch $branch): User
{
    test()->branch = $branch;

    return receiptClerk();
}

it('posts a draft once when two people post it at the same time', function () {
    $post = fn () => app(PostReceipt::class)->handle($this->draft, $this->user);

    twoLedgerConnections(function () use ($post): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', $post);

        // The second waits for the first's locks (the sequence, then the supplier) and gives up here.
        expect(fn () => onLedger('second', $post))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();

        try {
            onLedger('second', $post);
            $this->fail('A receipt was posted twice.');
        } catch (ApiError $error) {
            expect($error->errorCode)->toBe('not_draft');
        }
    });

    expect(DB::table('stock_movements')->where('source_id', $this->draft)->count())->toBe(1)
        ->and(DB::table('stock_levels')->where('branch_id', $this->branch->id)->value('quantity'))->toBe(3)
        ->and(DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->pluck('amount')->all())->toBe(['30.00'])
        ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('30.00')
        ->and(DB::table('goods_receipts')->where('id', $this->draft)->value('number'))->toBe('GRN-CONC-2027-000001');
})->group('mysql');
