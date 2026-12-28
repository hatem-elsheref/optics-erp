<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Queries\AttachmentToOpen;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Streams an attachment's file to whoever holds a valid signed URL for it (the `signed` middleware has checked it: the
 * id, expiry and shop's host are all signed). No session: images and PDFs open in a new tab or an <img>. Removed
 * attachments are gone at once, signature or not.
 */
final class AttachmentFileController extends Controller
{
    public function __invoke(string $attachment, AttachmentToOpen $attachmentToOpen): StreamedResponse
    {
        $attachment = $attachmentToOpen->handle($attachment);
        $disk = Storage::disk(PrescriptionAttachment::DISK);

        if (! $disk->exists($attachment->path)) {
            abort(404);
        }

        return $disk->response($attachment->path, $attachment->original_name, [
            'Content-Type' => $attachment->mime,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
            // Never a page: nothing in the file may run or load anything as this shop.
            'Content-Security-Policy' => "sandbox; default-src 'none'",
        ], 'inline');
    }
}
