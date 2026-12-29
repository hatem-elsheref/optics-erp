<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Shop-wide (no branch_id); archived, never deleted.
        Schema::create('suppliers', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('code', 20)->unique();
            $table->string('name', 120);
            // The ArabicSearch form of the name, and the Phone::searchDigits form of the mobile: what a search matches.
            $table->string('name_search');
            $table->string('mobile', 32)->nullable();
            $table->boolean('mobile_verified')->default(false);
            $table->string('mobile_search', 32)->nullable();
            $table->string('phone_alt', 32)->nullable();
            $table->string('address')->nullable();
            $table->string('tax_id', 40)->nullable();
            $table->text('notes')->nullable();
            // What the shop owes (negative: a credit with the supplier). The sum of its ledger, kept by PostSupplierEntry.
            $table->decimal('balance', 14, 2)->default(0);
            $table->boolean('opening_balance_set')->default(false);
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            // The list: active or archived, by name or by what is owed.
            $table->index(['archived_at', 'name']);
            $table->index(['archived_at', 'balance']);
        });

        // The shop's account with each supplier, seen from every branch. Never changed or removed: a mistake is fixed by
        // another document (a void, a return), which writes its own entry.
        Schema::create('supplier_ledger', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('supplier_id')->constrained();
            $table->string('type', 16);
            // Signed: positive, the shop owes more.
            $table->decimal('amount', 14, 2);
            // The balance when this entry was saved (save order); statements compute theirs by date when read.
            $table->decimal('balance_after', 14, 2);
            // Where the document was; null for an opening balance.
            $table->foreignUlid('branch_id')->nullable()->constrained();
            $table->string('source_type', 32);
            $table->char('source_id', 26);
            $table->date('occurred_on');
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->timestamp('created_at');

            $table->index(['supplier_id', 'occurred_on', 'created_at', 'id']);
            $table->index(['source_type', 'source_id']);
        });

        // The last price paid per supplier and variant, upserted when a receipt is posted.
        Schema::create('supplier_variant_prices', function (Blueprint $table): void {
            $table->foreignUlid('supplier_id')->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->decimal('last_unit_cost', 14, 4);
            $table->date('last_received_on');
            $table->timestamp('updated_at');

            $table->primary(['supplier_id', 'variant_id']);
            $table->index('variant_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_variant_prices');
        Schema::dropIfExists('supplier_ledger');
        Schema::dropIfExists('suppliers');
    }
};
