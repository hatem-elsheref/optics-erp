<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Resources;

use App\Modules\Audit\Resources\AuditEventResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read array<string, mixed> $resource what GetDashboard returns */
final class DashboardResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $dashboard = $this->resource;

        if (isset($dashboard['activity'])) {
            $dashboard['activity']['latest'] = AuditEventResource::collection($dashboard['activity']['latest']);
        }

        return $dashboard;
    }
}
