import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import type { ScheduleDayKey, TimeSlot } from "@/types/schedule";
import { prisma } from "@/lib/prisma";
import { findCommonSlots, mergeOverlapping, sortSlots } from "@/lib/scheduling/availability";
import { isScheduleDayKey, isValidTimeSlot, parseCandidateDaysJson, parseTimeSlotJson, sortDayKeys } from "@/lib/scheduling/format";

export const HOST_TOKEN_MAX_AGE = 60 * 60 * 24 * 30;
export const getHostTokenCookieName = (scheduleId: string) => `moim_host_${scheduleId}`;

export interface CreateScheduleInput {
  title: string;
  durationMinutes: number;
  candidateDays: ScheduleDayKey[];
  candidateStartHour: number;
  candidateEndHour: number;
  creatorId?: string | null;
}

export interface AddParticipantAvailabilityInput { name: string; available: TimeSlot[]; userId?: string; }
export interface CreatedSchedule { id: string; hostToken: string; }
export interface ScheduleParticipant { id: string; name: string; available: TimeSlot[]; submittedAt: string; userId?: string | null; }
export interface PublicSchedule {
  id: string; title: string; durationMinutes: number; candidateDays: ScheduleDayKey[];
  candidateStartHour: number; candidateEndHour: number; participantCount: number;
  status: "open" | "confirmed"; confirmedSlot?: TimeSlot; createdAt: string; creatorId?: string | null;
}
export interface HostSchedule extends PublicSchedule { participants: ScheduleParticipant[]; commonSlots: TimeSlot[]; }

type ScheduleWithParticipants = Prisma.ScheduleGetPayload<{ include: { participants: true } }>;
type ScheduleWithCount = Prisma.ScheduleGetPayload<{ include: { _count: { select: { participants: true } } } }>;

const MAX_CANDIDATE_DAYS = 14;
const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
const createToken = (bytes: number) => randomBytes(bytes).toString("base64url");
const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

function tokenMatches(expectedHash: string, receivedToken: string): boolean {
  const a = Buffer.from(expectedHash, "base64url");
  const b = Buffer.from(hashToken(receivedToken), "base64url");
  return a.length === b.length && timingSafeEqual(a, b);
}

function validateHourRange(startHour: number, endHour: number) {
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour) || startHour < 0 || endHour > 24 || startHour >= endHour) {
    throw new Error("hour range must be an integer range between 0 and 24");
  }
}

export async function createSchedule(input: CreateScheduleInput): Promise<CreatedSchedule> {
  const title = input.title.trim();
  if (title.length < 2 || title.length > 80) throw new Error("title must be between 2 and 80 characters");
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 15 || input.durationMinutes > 480) {
    throw new Error("durationMinutes must be between 15 and 480");
  }
  for (const d of input.candidateDays) if (!isScheduleDayKey(d)) throw new Error("candidateDays contains an invalid day");
  const candidateDays = sortDayKeys(input.candidateDays);
  if (candidateDays.length === 0) throw new Error("candidateDays must not be empty");
  if (candidateDays.length > MAX_CANDIDATE_DAYS) throw new Error("candidateDays must not exceed 14 days");
  validateHourRange(input.candidateStartHour, input.candidateEndHour);
  if ((input.candidateEndHour - input.candidateStartHour) * 60 < input.durationMinutes) {
    throw new Error("durationMinutes must not exceed the candidate time range");
  }

  const id = createToken(18);
  const hostToken = createToken(32);
  await prisma.schedule.create({
    data: { ...input, title, id, hostTokenHash: hashToken(hostToken), candidateDays: JSON.stringify(candidateDays) },
  });
  return { id, hostToken };
}

export async function getSchedulePublic(id: string): Promise<PublicSchedule | null> {
  const s = await prisma.schedule.findUnique({ where: { id }, include: { _count: { select: { participants: true } } } });
  return s ? toPublicSchedule(s) : null;
}

export async function getScheduleResult(id: string): Promise<HostSchedule | null> {
  const s = await prisma.schedule.findUnique({ where: { id }, include: { participants: true } });
  return s ? toHostSchedule(s) : null;
}

export async function getScheduleForHost(id: string, hostToken: string): Promise<HostSchedule | null> {
  const s = await prisma.schedule.findUnique({ where: { id }, include: { participants: true } });
  return s && tokenMatches(s.hostTokenHash, hostToken) ? toHostSchedule(s) : null;
}

export async function getScheduleForCreator(id: string, creatorId: string): Promise<HostSchedule | null> {
  const s = await prisma.schedule.findUnique({ where: { id }, include: { participants: true } });
  return s && s.creatorId === creatorId ? toHostSchedule(s) : null;
}

export async function getScheduleParticipantForUser(scheduleId: string, userId: string): Promise<ScheduleParticipant | null> {
  if (!userId) return null;
  const p = await prisma.scheduleParticipant.findFirst({ where: { scheduleId, userId } });
  return p ? toScheduleParticipant(p) : null;
}

export async function addParticipantAvailability(scheduleId: string, input: AddParticipantAvailabilityInput): Promise<ScheduleParticipant> {
  const participant = await prisma.$transaction(async (tx) => {
    const schedule = await tx.schedule.findUnique({ where: { id: scheduleId } });
    if (!schedule) throw new Error("schedule not found");
    if (schedule.status !== "open") throw new Error("schedule is not open");
    if ((await tx.schedule.updateMany({ where: { id: scheduleId, status: "open" }, data: { status: "open" } })).count !== 1) {
      throw new Error("schedule is not open");
    }

    const normName = input.name.trim();
    if (normName.length < 1 || normName.length > 40) throw new Error("participant name must be between 1 and 40 characters");
    if (input.available.length === 0) throw new Error("availability must not be empty");
    const candidateDays = parseCandidateDaysJson(schedule.candidateDays);
    for (const slot of input.available) {
      validateHourRange(slot.startHour, slot.endHour);
      if (!candidateDays.includes(slot.day) || slot.startHour < schedule.candidateStartHour || slot.endHour > schedule.candidateEndHour) {
        throw new Error("availability must stay inside the candidate window");
      }
    }
    const normalizedAvailable = JSON.stringify(mergeOverlapping(sortSlots(input.available)));

    const existing = await tx.scheduleParticipant.findFirst({
      where: input.userId ? { scheduleId, userId: input.userId } : { scheduleId, name: normName, userId: null },
    });

    if (existing) {
      return tx.scheduleParticipant.update({
        where: { id: existing.id },
        data: { name: normName, available: normalizedAvailable, submittedAt: new Date(), userId: input.userId ?? existing.userId },
      });
    }
    return tx.scheduleParticipant.create({
      data: { id: createToken(12), scheduleId, name: normName, available: normalizedAvailable, userId: input.userId ?? null },
    });
  }, SERIALIZABLE);

  return toScheduleParticipant(participant);
}

async function confirmScheduleWithAuth(id: string, authorize: (s: ScheduleWithParticipants) => boolean, slot: TimeSlot): Promise<HostSchedule> {
  const updated = await prisma.$transaction(async (tx) => {
    const schedule = await tx.schedule.findUnique({ where: { id }, include: { participants: true } });
    if (!schedule) throw new Error("schedule not found");
    if (!authorize(schedule)) throw new Error("invalid host token");
    if (schedule.status !== "open") throw new Error("schedule is not open");

    validateHourRange(slot.startHour, slot.endHour);
    const candidateDays = parseCandidateDaysJson(schedule.candidateDays);
    if (!candidateDays.includes(slot.day) || slot.startHour < schedule.candidateStartHour || slot.endHour > schedule.candidateEndHour) {
      throw new Error("confirmed slot must stay inside the candidate window");
    }
    const common = findCommonSlots(
      schedule.participants.map(toScheduleParticipant).map((p) => ({ userId: p.id, available: p.available })),
      { durationMinutes: schedule.durationMinutes },
    );
    const fits = common.some((c) => c.day === slot.day && c.startHour <= slot.startHour && c.endHour >= slot.endHour);
    if (!fits || (slot.endHour - slot.startHour) * 60 < schedule.durationMinutes) {
      throw new Error("confirmed slot must be inside the current common slots");
    }

    const res = await tx.schedule.updateMany({
      where: { id, status: "open" },
      data: { status: "confirmed", confirmedSlot: JSON.stringify({ day: slot.day, startHour: slot.startHour, endHour: slot.endHour }) },
    });
    if (res.count !== 1) throw new Error("schedule is not open");
    return tx.schedule.findUnique({ where: { id }, include: { participants: true } });
  }, SERIALIZABLE);

  if (!updated) throw new Error("schedule not found");
  return toHostSchedule(updated);
}

export const confirmSchedule = (id: string, hostToken: string, slot: TimeSlot) =>
  confirmScheduleWithAuth(id, (s) => tokenMatches(s.hostTokenHash, hostToken), slot);

export const confirmScheduleByCreator = (id: string, creatorId: string, slot: TimeSlot) =>
  confirmScheduleWithAuth(id, (s) => s.creatorId === creatorId, slot);

export async function deleteScheduleByCreator(id: string, creatorId: string): Promise<void> {
  const s = await prisma.schedule.findUnique({ where: { id } });
  if (!s) throw new Error("schedule not found");
  if (s.creatorId !== creatorId) throw new Error("forbidden");
  await prisma.schedule.delete({ where: { id } });
}

export const clearSchedules = () =>
  prisma.$transaction([prisma.scheduleParticipant.deleteMany(), prisma.schedule.deleteMany()]);

function toPublicSchedule(s: ScheduleWithParticipants | ScheduleWithCount): PublicSchedule {
  return {
    id: s.id, title: s.title, durationMinutes: s.durationMinutes,
    candidateDays: parseCandidateDaysJson(s.candidateDays),
    candidateStartHour: s.candidateStartHour, candidateEndHour: s.candidateEndHour,
    participantCount: "participants" in s ? s.participants.length : s._count.participants,
    status: s.status === "confirmed" ? "confirmed" : "open",
    confirmedSlot: parseTimeSlotJson(s.confirmedSlot),
    createdAt: s.createdAt.toISOString(), creatorId: s.creatorId,
  };
}

function toHostSchedule(s: ScheduleWithParticipants): HostSchedule {
  const participants = s.participants.map(toScheduleParticipant);
  return {
    ...toPublicSchedule(s),
    participants,
    commonSlots: findCommonSlots(
      participants.map((p) => ({ userId: p.id, available: p.available })),
      { durationMinutes: s.durationMinutes },
    ),
  };
}

function toScheduleParticipant(p: { id: string; name: string; available: string; submittedAt: Date; userId?: string | null }): ScheduleParticipant {
  let available: TimeSlot[] = [];
  try {
    const parsed = JSON.parse(p.available);
    if (Array.isArray(parsed)) available = parsed.filter(isValidTimeSlot).map((s) => ({ ...s }));
  } catch { available = []; }
  return { id: p.id, name: p.name, available, submittedAt: p.submittedAt.toISOString(), userId: p.userId };
}
