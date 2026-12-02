import { ImageResponse } from "next/og";
import { ScheduleOgCard } from "@/lib/og/card-template";
import { loadOgFonts } from "@/lib/og/fonts";
import {
  buildScheduleOgViewModel,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from "@/lib/og/schedule-og";

export const runtime = "nodejs";

export async function GET() {
  const viewModel = buildScheduleOgViewModel(null);
  const fonts = await loadOgFonts();

  return new ImageResponse(<ScheduleOgCard model={viewModel} />, {
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    fonts,
    headers: {
      "Cache-Control":
        "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    },
  });
}
