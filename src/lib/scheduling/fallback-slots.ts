import type { ScheduleDayKey, TimeSlot } from "@/types/schedule";
import { compareDayKeys, sortDayKeys } from "./format";

export interface NamedParticipantAvailability {
  id?: string;
  name: string;
  available: TimeSlot[];
}

export interface FallbackSlotRecommendation {
  slot: TimeSlot;
  availableNames: string[];
  absentNames: string[];
  availableCount: number;
  totalCount: number;
}

export interface FindFallbackSlotsInput {
  participants: NamedParticipantAvailability[];
  candidateDays: ScheduleDayKey[];
  candidateStartHour: number;
  candidateEndHour: number;
  durationMinutes?: number;
  limit?: number;
}

interface CandidateBlock {
  slot: TimeSlot;
  availableIndices: number[];
}

/**
 * 전원 가능 시간이 없을 때 불참자를 최소화하는 최다 인원 참석 대안 시간대를 찾는다.
 */
export function findBestFallbackSlots(
  input: FindFallbackSlotsInput,
): FallbackSlotRecommendation[] {
  const {
    participants,
    candidateDays,
    candidateStartHour,
    candidateEndHour,
    durationMinutes = 60,
    limit = 3,
  } = input;

  const totalCount = participants.length;
  if (totalCount < 2 || candidateDays.length === 0 || candidateStartHour >= candidateEndHour || limit <= 0) {
    return [];
  }

  const orderedDays = sortDayKeys(candidateDays);
  const hourMap = new Map<ScheduleDayKey, Map<number, number[]>>();
  for (const day of orderedDays) {
    const dayMap = new Map<number, number[]>();
    for (let hour = candidateStartHour; hour < candidateEndHour; hour += 1) {
      const indices: number[] = [];
      participants.forEach((p, idx) => {
        if (p.available.some((s) => s.day === day && s.startHour <= hour && s.endHour >= hour + 1)) {
          indices.push(idx);
        }
      });
      dayMap.set(hour, indices);
    }
    hourMap.set(day, dayMap);
  }

  const minHours = Math.max(1, Math.ceil(durationMinutes / 60));
  let candidates = collectMaximal(orderedDays, candidateStartHour, candidateEndHour, totalCount, hourMap, minHours);
  if (candidates.length === 0 && minHours > 1) {
    candidates = collectMaximal(orderedDays, candidateStartHour, candidateEndHour, totalCount, hourMap, 1);
  }

  candidates.sort((a, b) => {
    const countDiff = b.availableIndices.length - a.availableIndices.length;
    if (countDiff !== 0) return countDiff;
    const lenDiff = (b.slot.endHour - b.slot.startHour) - (a.slot.endHour - a.slot.startHour);
    if (lenDiff !== 0) return lenDiff;
    const dayDiff = compareDayKeys(a.slot.day, b.slot.day);
    return dayDiff !== 0 ? dayDiff : a.slot.startHour - b.slot.startHour;
  });

  const selected: FallbackSlotRecommendation[] = [];
  for (const cand of candidates) {
    if (selected.length >= limit) break;
    const overlaps = selected.some(
      (item) =>
        item.slot.day === cand.slot.day &&
        item.slot.startHour < cand.slot.endHour &&
        cand.slot.startHour < item.slot.endHour,
    );
    if (overlaps) continue;

    const availableSet = new Set(cand.availableIndices);
    const availableNames: string[] = [];
    const absentNames: string[] = [];
    participants.forEach((p, i) => (availableSet.has(i) ? availableNames : absentNames).push(p.name));

    selected.push({
      slot: cand.slot,
      availableNames,
      absentNames,
      availableCount: availableNames.length,
      totalCount,
    });
  }

  return selected;
}

function collectMaximal(
  orderedDays: ScheduleDayKey[],
  startLimit: number,
  endLimit: number,
  totalCount: number,
  hourMap: Map<ScheduleDayKey, Map<number, number[]>>,
  requiredHours: number,
): CandidateBlock[] {
  const candidates: CandidateBlock[] = [];
  for (const day of orderedDays) {
    const dayMap = hourMap.get(day);
    if (!dayMap) continue;
    for (let start = startLimit; start <= endLimit - requiredHours; start += 1) {
      let common = dayMap.get(start) ?? [];
      if (common.length < 2) continue;
      for (let end = start + 1; end <= endLimit; end += 1) {
        if (end > start + 1) {
          const nextSet = new Set(dayMap.get(end - 1) ?? []);
          common = common.filter((idx) => nextSet.has(idx));
        }
        if (common.length < 2) break;
        if (end - start < requiredHours || common.length >= totalCount) continue;
        const prev = start > startLimit ? dayMap.get(start - 1) : undefined;
        const next = end < endLimit ? dayMap.get(end) : undefined;
        const canLeft = prev !== undefined && containsAll(prev, common);
        const canRight = next !== undefined && containsAll(next, common);
        if (!canLeft && !canRight) {
          candidates.push({ slot: { day, startHour: start, endHour: end }, availableIndices: [...common] });
        }
      }
    }
  }
  return candidates;
}

function containsAll(superset: number[], subset: number[]): boolean {
  if (superset.length < subset.length) return false;
  const set = new Set(superset);
  return subset.every((item) => set.has(item));
}
