import { NextResponse } from "next/server";
import { z } from "zod";
import {
  confirmSchedule,
  confirmScheduleByCreator,
  deleteScheduleByCreator,
  getHostTokenCookieName,
  getScheduleForCreator,
  getScheduleForHost,
  getScheduleParticipantForUser,
  getScheduleResult,
  HOST_TOKEN_MAX_AGE,
} from "@/lib/schedules/store";
import { createApiHandler } from "@/lib/api-handler";
import { confirmScheduleSchema } from "@/features/schedules/schedule.schema";
import type { Session } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getReadableResult(id: string, session: Session | null) {
  const [participant, schedule] = await Promise.all([
    session ? getScheduleParticipantForUser(id, session.userId) : Promise.resolve(null),
    getScheduleResult(id),
  ]);
  return {
    schedule,
    isHost: false,
    hasSubmittedAvailability: Boolean(participant),
    participantName: participant?.name ?? null,
    isAuthenticated: Boolean(session),
  };
}

export const GET = createApiHandler<z.ZodTypeAny, { id: string }>(
  { loadSession: true },
  async ({ req, session, params: { id } }) => {
    if (session) {
      const creatorSchedule = await getScheduleForCreator(id, session.userId);
      if (creatorSchedule) return NextResponse.json({ schedule: creatorSchedule, isHost: true });
    }

    const queryToken = req.nextUrl.searchParams.get("hostToken");
    const hostToken = queryToken ?? req.cookies.get(getHostTokenCookieName(id))?.value;

    if (hostToken) {
      const hostSchedule = await getScheduleForHost(id, hostToken);
      if (hostSchedule) {
        const res = NextResponse.json({ schedule: hostSchedule, isHost: true });
        const isProd = process.env.NODE_ENV === "production" && process.env.E2E_TEST !== "true";
        res.cookies.set(getHostTokenCookieName(id), hostToken, {
          httpOnly: true,
          secure: isProd,
          sameSite: isProd ? "lax" : undefined,
          path: "/",
          maxAge: HOST_TOKEN_MAX_AGE,
        });
        return res;
      }
      if (queryToken) return NextResponse.json({ error: "invalid host token" }, { status: 403 });

      const readable = await getReadableResult(id, session);
      if (!readable.schedule) return NextResponse.json({ error: "schedule not found" }, { status: 404 });
      const res = NextResponse.json(readable);
      res.cookies.set(getHostTokenCookieName(id), "", { path: "/", maxAge: 0 });
      return res;
    }

    const readable = await getReadableResult(id, session);
    if (!readable.schedule) return NextResponse.json({ error: "schedule not found" }, { status: 404 });
    return NextResponse.json(readable);
  },
);

export const PATCH = createApiHandler<typeof confirmScheduleSchema, { id: string }>(
  { bodySchema: confirmScheduleSchema, loadSession: true },
  async ({ req, session, body, params: { id } }) => {
    try {
      if (session && (await getScheduleForCreator(id, session.userId))) {
        return NextResponse.json({
          schedule: await confirmScheduleByCreator(id, session.userId, body.confirmedSlot),
        });
      }
      const hostToken = body.hostToken?.trim() || req.cookies.get(getHostTokenCookieName(id))?.value;
      if (!hostToken) return NextResponse.json({ error: "hostToken is required" }, { status: 400 });
      return NextResponse.json({ schedule: await confirmSchedule(id, hostToken, body.confirmedSlot) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid request";
      if (message === "schedule not found") return NextResponse.json({ error: message }, { status: 404 });
      if (message === "invalid host token") return NextResponse.json({ error: message }, { status: 403 });
      throw error;
    }
  },
);

export const DELETE = createApiHandler<z.ZodTypeAny, { id: string }>(
  { requireAuth: true },
  async ({ session, params: { id } }) => {
    try {
      await deleteScheduleByCreator(id, session!.userId);
      return NextResponse.json({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid request";
      if (message === "schedule not found") return NextResponse.json({ error: message }, { status: 404 });
      if (message === "forbidden") return NextResponse.json({ error: "삭제 권한이 없습니다." }, { status: 403 });
      throw error;
    }
  },
);
