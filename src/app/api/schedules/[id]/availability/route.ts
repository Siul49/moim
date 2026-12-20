import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addParticipantAvailability,
  getSchedulePublic,
} from "@/lib/schedules/store";
import { createApiHandler } from "@/lib/api-handler";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit";
import { submitAvailabilitySchema } from "@/features/schedules/schedule.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createApiHandler<
  typeof submitAvailabilitySchema,
  { id: string }
>(
  {
    bodySchema: submitAvailabilitySchema,
    loadSession: true,
    rateLimit: RATE_LIMIT_POLICIES.submitAvailability,
  },
  async ({ session, body, params }) => {
    const { id } = params;

    try {
      const participant = await addParticipantAvailability(id, {
        name: body.name,
        available: body.available,
        userId: session?.userId,
      });

      return NextResponse.json(
        {
          participant,
          schedule: await getSchedulePublic(id),
        },
        { status: 201 },
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "invalid request";
      const status = message === "schedule not found" ? 404 : 400;
      return NextResponse.json({ error: message }, { status });
    }
  },
);

export type SubmitAvailabilityRouteParams = z.infer<
  typeof submitAvailabilitySchema
>;
