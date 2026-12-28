<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Resources;

use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An attachment, never its storage path: opened through `GET /api/attachments/{id}/url`. Needs `uploader`.
 *
 * @property-read PrescriptionAttachment $resource
 */
final class AttachmentResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $attachment = $this->resource;

        return [
            'id' => $attachment->id,
            'customer_id' => $attachment->customer_id,
            'prescription_id' => $attachment->prescription_id,
            'pending' => $attachment->pending,
            'original_name' => $attachment->original_name,
            'mime' => $attachment->mime,
            'size' => $attachment->size,
            'uploaded_by' => ['id' => $attachment->uploader->id, 'name' => $attachment->uploader->name],
            'created_at' => $attachment->created_at?->toIso8601String(),
        ];
    }
}
