import { NextResponse } from "next/server";
import { z } from "zod";
import { getScheduleResult } from "@/lib/schedules/store";
import { createApiHandler } from "@/lib/api-handler";
import { RATE_LIMIT_POLICIES } from "@/lib/rate-limit";
import {
  buildFallbackInsightSummary,
  generateScheduleInsight,
} from "@/lib/gemini/insight";
import { findBestFallbackSlots } from "@/lib/scheduling/fallback-slots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 추천 일정(또는 전원 불가 시 최다 참석 대안 시간)에 대한 해설을 반환한다.
 * 참여 링크를 가진 누구나 결과를 볼 수 있으므로 집계 결과(getScheduleResult)를 사용한다.
 * Gemini 키 미설정·호출 실패 시에도 사실 기반 요약 폴백을 돌려주며 200으로 응답한다.
 */
export const GET = createApiHandler<z.ZodTypeAny, { id: string }>(
  { rateLimit: RATE_LIMIT_POLICIES.scheduleInsight },
  async ({ params }) => {
    const { id } = params;

    const schedule = await getScheduleResult(id);
    if (!schedule) {
      return NextResponse.json(
        { error: "schedule not found" },
        { status: 404 },
      );
    }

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
      return NextResponse.json({
        insight: null,
        source: null,
        fallbackSlots: [],
      });
    }

    const insightInput = {
      title: schedule.title,
      durationMinutes: schedule.durationMinutes,
      participantCount: schedule.participants.length,
      recommendedSlots: schedule.commonSlots,
      fallbackSlots,
      participants: schedule.participants.map((p) => ({
        name: p.name,
        available: p.available,
      })),
    };

    const geminiInsight = await generateScheduleInsight(insightInput);
    if (geminiInsight) {
      return NextResponse.json({
        insight: geminiInsight,
        source: "gemini" as const,
        fallbackSlots,
      });
    }

    const summary = buildFallbackInsightSummary(insightInput);
    return NextResponse.json({
      insight: summary,
      source: summary ? ("summary" as const) : null,
      fallbackSlots,
    });
  },
);
