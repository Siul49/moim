import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getSchedulePublic } from "@/lib/schedules/store";
import { ScheduleOgCard } from "@/lib/og/card-template";
import { loadOgFonts } from "@/lib/og/fonts";
import {
  buildScheduleOgViewModel,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from "@/lib/og/schedule-og";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let schedule = null;

  try {
    schedule = await getSchedulePublic(id);
  } catch (error) {
    console.error("[og] 모임 조회 실패 — 기본 OG 카드로 폴백:", error);
  }

  const viewModel = buildScheduleOgViewModel(schedule);
  const fonts = await loadOgFonts();
  const hasVersionQuery = request.nextUrl.searchParams.has("v");

  // 상태가 바뀌면 ?v= 쿼리가 갱신되므로 버전이 붙은 정상 응답은 길게 캐싱한다.
  const cacheControl =
    schedule && hasVersionQuery
      ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
      : "public, max-age=60, s-maxage=300";

  return new ImageResponse(<ScheduleOgCard model={viewModel} />, {
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    fonts,
    headers: {
      "Cache-Control": cacheControl,
    },
  });
}
