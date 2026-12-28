<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Actions\RemoveAttachment;
use App\Modules\Prescriptions\Actions\StoreAttachment;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Queries\CustomerAttachments;
use App\Modules\Prescriptions\Requests\AttachmentUrlRequest;
use App\Modules\Prescriptions\Requests\ListAttachmentsRequest;
use App\Modules\Prescriptions\Requests\RemoveAttachmentRequest;
use App\Modules\Prescriptions\Requests\StoreAttachmentRequest;
use App\Modules\Prescriptions\Resources\AttachmentResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\URL;

final class AttachmentController extends Controller
{
    /** How long a signed URL opens the file. */
    public const URL_MINUTES = 5;

    public function index(ListAttachmentsRequest $request, Customer $customer, CustomerAttachments $attachments): JsonResponse
    {
        $page = $attachments->handle(
            $customer,
            $request->validated('prescription_id'),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($page, AttachmentResource::class);
    }

    public function store(StoreAttachmentRequest $request, Customer $customer, StoreAttachment $storeAttachment): JsonResponse
    {
        $attachment = $storeAttachment->handle($customer, $request->attachmentData(), $request->user());

        return response()->json(['data' => new AttachmentResource($attachment->load('uploader:id,name'))], 201);
    }

    public function url(AttachmentUrlRequest $request, PrescriptionAttachment $attachment): JsonResponse
    {
        $expiresAt = now()->addMinutes(self::URL_MINUTES)->toImmutable();

        return response()->json(['data' => [
            'url' => URL::temporarySignedRoute('files.attachment', $expiresAt, ['attachment' => $attachment->id]),
            'expires_at' => $expiresAt->toIso8601String(),
        ]]);
    }

    public function destroy(
        RemoveAttachmentRequest $request,
        PrescriptionAttachment $attachment,
        RemoveAttachment $removeAttachment,
    ): JsonResponse {
        $removeAttachment->handle($attachment);

        return response()->json(['data' => null]);
    }
}
