<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Actions\CorrectPrescription;
use App\Modules\Prescriptions\Actions\RecordPrescription;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Queries\CustomerPrescriptions;
use App\Modules\Prescriptions\Queries\ShowPrescription;
use App\Modules\Prescriptions\Requests\ListPrescriptionsRequest;
use App\Modules\Prescriptions\Requests\StorePrescriptionRequest;
use App\Modules\Prescriptions\Requests\ViewPrescriptionRequest;
use App\Modules\Prescriptions\Resources\PrescriptionListResource;
use App\Modules\Prescriptions\Resources\PrescriptionResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class PrescriptionController extends Controller
{
    public function index(ListPrescriptionsRequest $request, Customer $customer, CustomerPrescriptions $prescriptions): JsonResponse
    {
        $page = $prescriptions->handle($customer, (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, PrescriptionListResource::class);
    }

    public function show(ViewPrescriptionRequest $request, Prescription $prescription, ShowPrescription $showPrescription): JsonResponse
    {
        return response()->json(['data' => new PrescriptionResource($showPrescription->handle($prescription))]);
    }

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
