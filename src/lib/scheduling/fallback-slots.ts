import type { DayCode, TimeSlot } from "@/types/schedule";

const DAY_ORDER: DayCode[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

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
  candidateDays: DayCode[];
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
  if (
    totalCount < 2 ||
    candidateDays.length === 0 ||
    candidateStartHour >= candidateEndHour ||
    limit <= 0
  ) {
    return [];
  }

  const orderedDays = Array.from(new Set(candidateDays)).sort(
    (a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b),
  );

  const hourAvailability = buildHourAvailabilityMap(
    participants,
    orderedDays,
    candidateStartHour,
    candidateEndHour,
  );

  const minHours = Math.max(1, Math.ceil(durationMinutes / 60));

  let candidates = collectMaximalCandidates(
    orderedDays,
    candidateStartHour,
    candidateEndHour,
    totalCount,
    hourAvailability,
    minHours,
  );

  // 모임 소요시간을 모두 채우는 대안이 없으면 최소 1시간이라도 겹치는 대안으로 폴백한다.
  if (candidates.length === 0 && minHours > 1) {
    candidates = collectMaximalCandidates(
      orderedDays,
      candidateStartHour,
      candidateEndHour,
      totalCount,
      hourAvailability,
      1,
    );
  }

  candidates.sort((a, b) => {
    if (b.availableIndices.length !== a.availableIndices.length) {
      return b.availableIndices.length - a.availableIndices.length;
    }
    const durationDiff =
      b.slot.endHour - b.slot.startHour - (a.slot.endHour - a.slot.startHour);
    if (durationDiff !== 0) {
      return durationDiff;
    }
    const dayDiff =
      DAY_ORDER.indexOf(a.slot.day) - DAY_ORDER.indexOf(b.slot.day);
    if (dayDiff !== 0) {
      return dayDiff;
    }
    return a.slot.startHour - b.slot.startHour;
  });

  const selected: FallbackSlotRecommendation[] = [];

  for (const candidate of candidates) {
    if (selected.length >= limit) break;

    const overlapsSelected = selected.some(
      (item) =>
        item.slot.day === candidate.slot.day &&
        item.slot.startHour < candidate.slot.endHour &&
        candidate.slot.startHour < item.slot.endHour,
    );
    if (overlapsSelected) continue;

    const availableSet = new Set(candidate.availableIndices);
    const availableNames: string[] = [];
    const absentNames: string[] = [];

    participants.forEach((participant, index) => {
      if (availableSet.has(index)) {
        availableNames.push(participant.name);
      } else {
        absentNames.push(participant.name);
      }
    });

    selected.push({
      slot: candidate.slot,
      availableNames,
      absentNames,
      availableCount: availableNames.length,
      totalCount,
    });
  }

  return selected;
}

function buildHourAvailabilityMap(
  participants: NamedParticipantAvailability[],
  orderedDays: DayCode[],
  candidateStartHour: number,
  candidateEndHour: number,
): Map<DayCode, Map<number, number[]>> {
  const result = new Map<DayCode, Map<number, number[]>>();

  for (const day of orderedDays) {
    const dayMap = new Map<number, number[]>();
    for (let hour = candidateStartHour; hour < candidateEndHour; hour++) {
      const availableIndices: number[] = [];
      participants.forEach((participant, index) => {
        const isAvailable = participant.available.some(
          (slot) =>
            slot.day === day && slot.startHour <= hour && slot.endHour >= hour + 1,
        );
        if (isAvailable) {
          availableIndices.push(index);
        }
      });
      dayMap.set(hour, availableIndices);
    }
    result.set(day, dayMap);
  }

  return result;
}

function collectMaximalCandidates(
  orderedDays: DayCode[],
  candidateStartHour: number,
  candidateEndHour: number,
  totalCount: number,
  hourAvailability: Map<DayCode, Map<number, number[]>>,
  requiredHours: number,
): CandidateBlock[] {
  const candidates: CandidateBlock[] = [];

  for (const day of orderedDays) {
    const dayMap = hourAvailability.get(day);
    if (!dayMap) continue;

    for (
      let start = candidateStartHour;
      start <= candidateEndHour - requiredHours;
      start++
    ) {
      let commonIndices = dayMap.get(start) ?? [];
      if (commonIndices.length < 2) continue;

      for (let end = start + 1; end <= candidateEndHour; end++) {
        if (end > start + 1) {
          const nextHourIndices = new Set(dayMap.get(end - 1) ?? []);
          commonIndices = commonIndices.filter((idx) => nextHourIndices.has(idx));
        }

        if (commonIndices.length < 2) break;

        // 전원 참석(totalCount)은 commonSlots 대상이므로 partial 대안(2 <= count < totalCount)만 수집한다.
        if (end - start < requiredHours || commonIndices.length >= totalCount) {
          continue;
        }

        const prevIndices = start > candidateStartHour ? dayMap.get(start - 1) : undefined;
        const nextIndices = end < candidateEndHour ? dayMap.get(end) : undefined;

        const canExtendLeft =
          prevIndices !== undefined && containsAll(prevIndices, commonIndices);
        const canExtendRight =
          nextIndices !== undefined && containsAll(nextIndices, commonIndices);

        if (!canExtendLeft && !canExtendRight) {
          candidates.push({
            slot: { day, startHour: start, endHour: end },
            availableIndices: [...commonIndices],
          });
        }
      }
    }
  }

  return candidates;
}

function containsAll(superset: number[], subset: number[]): boolean {
  if (superset.length < subset.length) return false;
  const supersetMap = new Set(superset);
  return subset.every((item) => supersetMap.has(item));
}
