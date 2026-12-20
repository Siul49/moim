import { NextResponse } from "next/server";
import { z } from "zod";
import { getScheduleResult } from "@/lib/schedules/store";
import { createApiHandler } from "@/lib/api-handler";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit";
import { buildFallbackInsightSummary, generateScheduleInsight } from "@/lib/gemini/insight";
import { findBestFallbackSlots } from "@/lib/scheduling/fallback-slots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createApiHandler<z.ZodTypeAny, { id: string }>(
  { rateLimit: RATE_LIMIT_POLICIES.scheduleInsight },
  async ({ params: { id } }) => {
    const schedule = await getScheduleResult(id);
    if (!schedule) return NextResponse.json({ error: "schedule not found" }, { status: 404 });

    const fallbackSlots =
      schedule.commonSlots.length === 0
        ? findBestFallbackSlots({
            participants: schedule.participants,
            candidateDays: schedule.candidateDays,
            candidateStartHour: schedule.candidateStartHour,
            candidateEndHour: schedule.candidateEndHour,
            durationMinutes: schedule.durationMinutes,
            limit: 3,
          })
        : [];

    if (schedule.commonSlots.length === 0 && fallbackSlots.length === 0) {
      return NextResponse.json({ insight: null, source: null, fallbackSlots: [] });
    }

    const insightInput = {
      title: schedule.title,
      durationMinutes: schedule.durationMinutes,
      participantCount: schedule.participants.length,
      recommendedSlots: schedule.commonSlots,
      fallbackSlots,
      participants: schedule.participants.map((p) => ({ name: p.name, available: p.available })),
    };

    const geminiInsight = await generateScheduleInsight(insightInput);
    if (geminiInsight) return NextResponse.json({ insight: geminiInsight, source: "gemini" as const, fallbackSlots });

    const summary = buildFallbackInsightSummary(insightInput);
    return NextResponse.json({ insight: summary, source: summary ? ("summary" as const) : null, fallbackSlots });
  },
);
