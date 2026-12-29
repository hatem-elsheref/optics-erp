<?php

namespace App\Providers;

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Cash\Models\CashMovement;
use App\Modules\Cash\Models\CashShift;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Shared\Http\CodedValidator;
use App\Shared\Http\Middleware\EnsureTenantIsUsable;
use App\Shared\Http\Middleware\ResolveBranch;
use Illuminate\Cache\CacheManager;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // A cache that tenancy never swaps for its tagged one (see TenantProfile).
        $this->app->singleton('cache.central', fn ($app) => new CacheManager($app));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(Router $router): void
    {
        // Part of the "tenant" group, so every module's tenant routes get it.
        $router->aliasMiddleware('tenant.usable', EnsureTenantIsUsable::class);
        $router->pushMiddlewareToGroup('tenant', 'tenant.usable');

        // For branch-scoped route groups, after authentication: ->middleware(['staff', 'branch']).
        $router->aliasMiddleware('branch', ResolveBranch::class);

        // Replaces the blueprint's language switch, which needs a web session and would start one on central, where
        // there is no sessions table. The SPA sends Accept-Language instead.
        Route::get('locale/{locale}', static fn () => abort(404))->name('blueprint.locale');

        // Stored wherever a row names another by type, e.g. audit subject_type: short and independent of class names.
        // Enforced, so recording a model that is missing here fails. Neither stancl nor Sanctum's sessions use morphs.
        Relation::enforceMorphMap([
            'attachment' => PrescriptionAttachment::class,
            'branch' => Branch::class,
            'brand' => Brand::class,
            'cash_movement' => CashMovement::class,
            'cash_shift' => CashShift::class,
            'customer' => Customer::class,
            'family' => Family::class,
            'goods_receipt' => GoodsReceipt::class,
            'prescription' => Prescription::class,
            'product' => Product::class,
            'role' => Role::class,
            'stock_adjustment' => StockAdjustment::class,
            'stock_transfer' => StockTransfer::class,
            'supplier' => Supplier::class,
            'supplier_ledger' => SupplierLedgerEntry::class,
            'supplier_payment' => SupplierPayment::class,
            'supplier_return' => SupplierReturn::class,
            'user' => User::class,
            'variant' => ProductVariant::class,
        ]);

        // ErrorEnvelope needs to know which rule produced each message.
        Validator::resolver(fn (...$arguments) => new CodedValidator(...$arguments));
    }
}
