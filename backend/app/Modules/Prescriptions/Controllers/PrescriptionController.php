<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Actions\CorrectPrescription;
use App\Modules\Prescriptions\Actions\RecordPrescription;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Queries\ShowPrescription;
use App\Modules\Prescriptions\Requests\StorePrescriptionRequest;
use App\Modules\Prescriptions\Resources\PrescriptionResource;
use Illuminate\Http\JsonResponse;

final class PrescriptionController extends Controller
{
    public function store(
        StorePrescriptionRequest $request,
        Customer $customer,
        RecordPrescription $recordPrescription,
        ShowPrescription $showPrescription,
    ): JsonResponse {
        $prescription = $recordPrescription->handle($customer, $request->prescriptionData(), $request->user());

        return response()->json(['data' => new PrescriptionResource($showPrescription->handle($prescription))], 201);
    }

    public function correct(
        StorePrescriptionRequest $request,
        Prescription $prescription,
        CorrectPrescription $correctPrescription,
        ShowPrescription $showPrescription,
    ): JsonResponse {
        $correction = $correctPrescription->handle($prescription, $request->prescriptionData(), $request->user());

        return response()->json(['data' => new PrescriptionResource($showPrescription->handle($correction))], 201);
    }
}
