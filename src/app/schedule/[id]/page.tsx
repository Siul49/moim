import type { Metadata } from "next";
import { getSchedulePublic } from "@/lib/schedules/store";
import { buildScheduleMetadata, getAppBaseUrl } from "@/lib/og/schedule-og";
import { ScheduleRoomClient } from "./ScheduleRoomClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  let schedule = null;

  try {
    schedule = await getSchedulePublic(id);
  } catch (error) {
    console.error("[metadata] 모임 OG 조회 실패 — 기본 메타데이터 사용:", error);
  }

  return buildScheduleMetadata(schedule, id, getAppBaseUrl());
}

export default async function ScheduleParticipantPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hostToken?: string; participate?: string }>;
}) {
  const { id } = await params;
  const { hostToken, participate } = await searchParams;

  return (
    <ScheduleRoomClient
      scheduleId={id}
      hostToken={hostToken ?? ""}
      forceParticipant={participate === "1"}
    />
  );
}
