<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The catalog is shop-wide: no branch_id. Its rows are archived, never deleted.
        Schema::create('brands', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name', 80)->unique();
            // The ArabicSearch form: two spellings of one name are one brand.
            $table->string('name_search')->unique();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('code', 20)->unique();
            $table->string('kind', 16);
            $table->foreignUlid('brand_id')->nullable()->constrained();
            $table->string('name', 120);
            $table->string('name_search')->index();
            $table->text('description')->nullable();
            $table->string('stock_mode', 8)->default('stocked');
            // The shelf price, VAT included.
            $table->decimal('price', 14, 2);
            $table->decimal('vat_rate', 5, 2)->default('14.00');
            $table->string('eta_item_code', 100)->nullable();
            $table->string('unit', 8)->default('EA');
            $table->unsignedInteger('reorder_point')->nullable();
            // Frames and sunglasses.
            $table->string('material', 16)->nullable();
            $table->string('rim', 8)->nullable();
            $table->string('gender', 8)->nullable();
            // Spectacle lenses.
            $table->string('lens_design', 16)->nullable();
            $table->string('lens_index', 4)->nullable();
            $table->json('coatings')->nullable();
            // Contact lenses.
            $table->string('replacement', 16)->nullable();
            $table->unsignedSmallInteger('pack_size')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->index(['kind', 'archived_at']);
        });

        Schema::create('product_variants', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('product_id')->constrained();
            $table->string('sku', 20)->unique();
            $table->string('barcode', 14)->nullable()->unique();
            $table->string('barcode_source', 10)->nullable();
            // Overrides of the product's.
            $table->decimal('price', 14, 2)->nullable();
            $table->unsignedInteger('reorder_point')->nullable();
            // Frames and sunglasses.
            $table->string('color_name', 60)->nullable();
            $table->string('color_code', 40)->nullable();
            $table->unsignedSmallInteger('eye_size')->nullable();
            $table->unsignedSmallInteger('bridge')->nullable();
            $table->unsignedSmallInteger('temple')->nullable();
            // Stocked lenses; bc and dia are for contact lenses.
            $table->decimal('sph', 5, 2)->nullable();
            $table->decimal('cyl', 5, 2)->nullable();
            $table->unsignedSmallInteger('axis')->nullable();
            $table->decimal('add', 4, 2)->nullable();
            $table->decimal('bc', 4, 2)->nullable();
            $table->decimal('dia', 4, 1)->nullable();
            // Solutions and accessories.
            $table->string('variant_label', 80)->nullable();
            // VariantSignature, compared byte for byte: it is already folded as far as two variants may be alike.
            $table->string('signature', 191)->collation('utf8mb4_bin');
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->unique(['product_id', 'signature']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_variants');
        Schema::dropIfExists('products');
        Schema::dropIfExists('brands');
    }
};
