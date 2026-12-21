import { NextResponse } from "next/server";
import { z } from "zod";
import { apiFetchPublic } from "@/lib/api-client";

const triageEnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.record(z.string(), z.unknown()),
});

const doctorSchema = z.object({
  _id: z.string().min(1),
  name: z.string().min(1),
  rating: z.number().optional(),
  location: z.string().optional(),
  departmentId: z
    .union([
      z.string(),
      z.object({
        name: z.string().optional(),
      }),
    ])
    .optional(),
});

const doctorSearchSchema = z.object({
  doctors: z.array(doctorSchema),
});

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return NextResponse.json(
      { success: false, message: "Authentication required." },
      { status: 401 },
    );
  }

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  try {
    const triageResponse = await apiFetchPublic("/api/ai/triage", {
      method: "POST",
      headers: {
        authorization,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(requestBody),
    });
    const triageText = await triageResponse.text();
    let triagePayload: unknown;
    try {
      triagePayload = JSON.parse(triageText);
    } catch {
      return NextResponse.json(
        { success: false, message: "The triage service returned invalid JSON." },
        { status: 502 },
      );
    }

    if (!triageResponse.ok) {
      return NextResponse.json(triagePayload, {
        status: triageResponse.status,
      });
    }

    const parsedTriage = triageEnvelopeSchema.safeParse(triagePayload);
    if (!parsedTriage.success) {
      return NextResponse.json(
        { success: false, message: "The triage service returned an unexpected response." },
        { status: 502 },
      );
    }

    const department = parsedTriage.data.data.recommendedDepartment;
    if (
      typeof department !== "string" ||
      parsedTriage.data.data.responseType === "greeting" ||
      parsedTriage.data.data.responseType === "off_topic"
    ) {
      return NextResponse.json(parsedTriage.data);
    }

    const doctorQuery = new URLSearchParams({
      department,
      topRated: "true",
      sortBy: "rating",
      sortOrder: "desc",
      limit: "2",
    });
    const doctorResponse = await apiFetchPublic(
      `/api/doctors?${doctorQuery.toString()}`,
      { headers: { accept: "application/json" }, cache: "no-store" },
    );
    const doctorText = await doctorResponse.text();
    let doctorPayload: unknown;
    try {
      doctorPayload = JSON.parse(doctorText);
    } catch {
      return NextResponse.json(
        { success: false, message: "The doctor directory returned invalid JSON." },
        { status: 502 },
      );
    }

    if (!doctorResponse.ok) {
      return NextResponse.json(doctorPayload, { status: doctorResponse.status });
    }

    const parsedDoctors = doctorSearchSchema.safeParse(doctorPayload);
    if (!parsedDoctors.success) {
      return NextResponse.json(
        { success: false, message: "The doctor directory returned an unexpected response." },
        { status: 502 },
      );
    }

    const recommendedDoctors = parsedDoctors.data.doctors.map((doctor) => ({
      id: doctor._id,
      name: doctor.name,
      specialty:
        typeof doctor.departmentId === "object"
          ? doctor.departmentId.name || department
          : department,
      ...(doctor.rating === undefined ? {} : { rating: doctor.rating }),
      ...(doctor.location === undefined ? {} : { location: doctor.location }),
    }));

    return NextResponse.json({
      ...parsedTriage.data,
      data: {
        ...parsedTriage.data.data,
        recommendedDoctors,
      },
    });
  } catch (error) {
    console.error("AI assistant route failed to fetch triage or doctor data.", error);
    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "The AI assistant could not complete this request.",
      },
      { status: 502 },
    );
  }
}
