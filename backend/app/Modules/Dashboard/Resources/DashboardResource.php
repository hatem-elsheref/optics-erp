<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Resources;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Resources\AuditEventResource;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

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

        if (isset($dashboard['today'])) {
            $dashboard['today']['events'] = $this->events($dashboard['today']['events']);
        }

        if (isset($dashboard['unassigned_users'])) {
            $dashboard['unassigned_users'] = $dashboard['unassigned_users']
                ->map(fn (User $user): array => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'created_at' => $user->created_at?->toIso8601String(),
                ])
                ->all();
        }

        if (isset($dashboard['password_requests'])) {
            $dashboard['password_requests']['items'] = $dashboard['password_requests']['items']
                ->map(fn (PasswordResetRequest $passwordRequest): array => [
                    'id' => $passwordRequest->id,
                    'user' => ['id' => $passwordRequest->user->id, 'name' => $passwordRequest->user->name],
                    'created_at' => $passwordRequest->created_at?->toIso8601String(),
                ])
                ->all();
        }

        return $dashboard;
    }

    /**
     * Lighter than the trail's own rows: what a timeline needs.
     *
     * @param  Collection<int, AuditEvent>  $events
     * @return list<array<string, mixed>>
     */
    private function events(Collection $events): array
    {
        return $events->map(fn (AuditEvent $event): array => [
            'id' => $event->id,
            'event' => $event->event,
            'occurred_at' => $event->occurred_at->toIso8601String(),
            'actor' => $event->actor_id === null && $event->actor_name === null
                ? null
                : ['id' => $event->actor_id, 'name' => $event->actor_name],
            'subject_label' => $event->subject_label,
            'subject_type' => $event->subject_type,
            'subject_id' => $event->subject_id,
            'branch_id' => $event->branch_id,
        ])->values()->all();
    }
}
