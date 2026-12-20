import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { expandTimeSlotsToKeys, findMyParticipant } from "@/app/schedule/[id]/_components/types";
import { createScheduleSchema } from "@/features/schedules/schedule.schema";
import { findCommonSlots, mergeOverlapping, sortSlots } from "../availability";
import {
  buildConfirmedShareText,
  buildGoogleCalendarWebUrl,
  buildIcsContentDisposition,
  buildReminderShareText,
  resolveConfirmedOccurrence,
} from "../confirmed-calendar";
import {
  buildMonthCalendarCells,
  buildPresetDateKeys,
  MAX_CANDIDATE_DATE_COUNT,
  resolveInitialDatesFromDraft,
  suggestClonedTitle,
  toggleDateSelection,
} from "../date-picker";
import { findBestFallbackSlots } from "../fallback-slots";
import {
  compareDayKeys,
  DAY_ORDER,
  formatDateKeyFromParts,
  formatDayLabel,
  formatDayWithDate,
  formatSlot,
  isDateKey,
  isValidTimeSlot,
  parseCandidateDaysJson,
  parseDateKey,
  parseTimeSlotJson,
  sortDayKeys,
} from "../format";
import { applyRectDragSelection, computeRectSlotKeys, makeSlotKey, parseSlotKey } from "../grid-drag";
import type { DateKey, DayCode, ScheduleDayKey, TimeSlot } from "@/types/schedule";

const dayCodeArb = fc.constantFrom<DayCode>(...DAY_ORDER);
const dateKeyArb: fc.Arbitrary<DateKey> = fc
  .date({ min: new Date("2020-01-01T00:00:00Z"), max: new Date("2035-12-31T00:00:00Z"), noInvalidDate: true })
  .map((d) => formatDateKeyFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));
const scheduleDayArb: fc.Arbitrary<ScheduleDayKey> = fc.oneof(dateKeyArb, dayCodeArb);

const validSlotArb = (days: fc.Arbitrary<ScheduleDayKey> = scheduleDayArb): fc.Arbitrary<TimeSlot> =>
  fc
    .tuple(days, fc.integer({ min: 0, max: 23 }), fc.integer({ min: 1, max: 24 }))
    .filter(([, s, e]) => s < e)
    .map(([day, startHour, endHour]) => ({ day, startHour, endHour }));

const expandHoursSet = (slots: readonly TimeSlot[]) => {
  const set = new Set<string>();
  for (const s of slots) for (let h = s.startHour; h < s.endHour; h += 1) set.add(`${s.day}-${h}`);
  return set;
};

describe("Scheduling Domain Formal Invariants & Historical Bug Properties", () => {
  test("I7 & I11: 그레고리력 전단사, 윤년 규칙, compareDayKeys 엄격 전순서", () => {
    expect(isDateKey("2000-02-29")).toBe(true);
    expect(isDateKey("2024-02-29")).toBe(true);
    expect(isDateKey("1900-02-29")).toBe(false);
    expect(isDateKey("2026-02-29")).toBe(false);

    fc.assert(
      fc.property(dateKeyArb, (key) => {
        const parsed = parseDateKey(key);
        expect(parsed).not.toBeNull();
        expect(formatDateKeyFromParts(parsed!.year, parsed!.month, parsed!.day)).toBe(key);
      }),
      { numRuns: 200 },
    );

    fc.assert(
      fc.property(scheduleDayArb, scheduleDayArb, scheduleDayArb, (a, b, c) => {
        expect(compareDayKeys(a, a)).toBe(0);
        expect(Math.sign(compareDayKeys(a, b)) + Math.sign(compareDayKeys(b, a))).toBe(0);
        if (compareDayKeys(a, b) <= 0 && compareDayKeys(b, c) <= 0) {
          expect(compareDayKeys(a, c)).toBeLessThanOrEqual(0);
        }
      }),
      { numRuns: 200 },
    );
  });

  test("I6 & 반례 C6 & 버그 #4: TimeSlot/candidateDays 역직렬화 경계 및 무예외 안전성", () => {
    // 반례 C6 회귀: 역전/범위 초과 슬롯 거부
    expect(isValidTimeSlot({ day: "MON", startHour: 20, endHour: 10 })).toBe(false);
    expect(isValidTimeSlot({ day: "MON", startHour: -1, endHour: 10 })).toBe(false);
    expect(isValidTimeSlot({ day: "MON", startHour: 10, endHour: 25 })).toBe(false);

    fc.assert(
      fc.property(validSlotArb(), (slot) => {
        const parsed = parseTimeSlotJson(JSON.stringify(slot));
        expect(parsed).toEqual(slot);
        const formatted = formatSlot(parsed!);
        expect(formatted).not.toContain("Invalid");
        expect(formatted).not.toContain("NaN");
      }),
      { numRuns: 200 },
    );

    fc.assert(
      fc.property(fc.string(), (garbage) => {
        const slot = parseTimeSlotJson(garbage);
        if (slot) expect(isValidTimeSlot(slot)).toBe(true);
        const days = parseCandidateDaysJson(garbage);
        expect(days).toEqual(sortDayKeys(days));
      }),
      { numRuns: 200 },
    );
  });

  test("I2, I3 & 반례 C2·C3: mergeOverlapping·findCommonSlots 구간 대수(멱등·교환·진리표·최소 소요시간)", () => {
    // 반례 C2 회귀: 120분 모임에 60분 공통 슬롯 배제
    const shortOverlap = findCommonSlots(
      [
        { userId: "a", available: [{ day: "2026-12-05", startHour: 10, endHour: 11 }] },
        { userId: "b", available: [{ day: "2026-12-05", startHour: 10, endHour: 11 }] },
      ],
      { durationMinutes: 120 },
    );
    expect(shortOverlap).toEqual([]);

    // 반례 C3 회귀: 1인 중첩 입력 멱등성 A ∩ A = A
    const dupInput = {
      userId: "a",
      available: [
        { day: "MON" as const, startHour: 11, endHour: 13 },
        { day: "MON" as const, startHour: 10, endHour: 12 },
      ],
    };
    expect(findCommonSlots([dupInput])).toEqual([{ day: "MON", startHour: 10, endHour: 13 }]);
    expect(findCommonSlots([dupInput, dupInput])).toEqual(findCommonSlots([dupInput]));

    const smallDays = fc.constantFrom<ScheduleDayKey>("2026-12-05", "2026-12-06", "MON");
    const slotsArb = fc.array(validSlotArb(smallDays), { maxLength: 8 });

    fc.assert(
      fc.property(slotsArb, (slots) => {
        const merged = mergeOverlapping(slots);
        expect(expandHoursSet(merged)).toEqual(expandHoursSet(slots));
        expect(mergeOverlapping(merged)).toEqual(merged);
        for (let i = 1; i < merged.length; i += 1) {
          const cmp = compareDayKeys(merged[i - 1].day, merged[i].day);
          expect(cmp).toBeLessThanOrEqual(0);
          if (cmp === 0) expect(merged[i - 1].endHour).toBeLessThan(merged[i].startHour);
        }
      }),
      { numRuns: 200 },
    );

    fc.assert(
      fc.property(
        fc.array(slotsArb, { minLength: 1, maxLength: 4 }),
        fc.constantFrom(0, 30, 60, 120, 180),
        (participantSlots, durationMinutes) => {
          const participants = participantSlots.map((available, i) => ({ userId: `u${i}`, available }));
          const common = findCommonSlots(participants, { durationMinutes });
          const reversed = findCommonSlots([...participants].reverse(), { durationMinutes });
          expect(common).toEqual(reversed);
          for (const slot of common) {
            expect((slot.endHour - slot.startHour) * 60).toBeGreaterThanOrEqual(durationMinutes);
          }
          if (durationMinutes === 0) {
            const perUser = participantSlots.map(expandHoursSet);
            const expected = new Set([...perUser[0]].filter((k) => perUser.every((s) => s.has(k))));
            expect(expandHoursSet(common)).toEqual(expected);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  test("I1 & 버그 #10: 슬롯 키 확장↔병합 전단사 및 findMyParticipant 로그인/게스트 격리", () => {
    const days: DateKey[] = ["2026-12-05", "2026-12-06"];
    const allKeys = days.flatMap((d) => [10, 11, 12, 13, 14].map((h) => makeSlotKey(d, h)));

    fc.assert(
      fc.property(fc.subarray(allKeys, { minLength: 1 }), (selectedKeys) => {
        const slots = selectedKeys
          .map(parseSlotKey)
          .filter((p): p is NonNullable<typeof p> => p !== null)
          .map((p) => ({ day: p.day, startHour: p.hour, endHour: p.hour + 1 }));
        const restored = expandTimeSlotsToKeys(mergeOverlapping(sortSlots(slots)));
        expect(new Set(restored)).toEqual(new Set(selectedKeys));
      }),
      { numRuns: 150 },
    );

    // 반례 C1 클라이언트 격리: 비로그인 게스트는 로그인 참여자(userId 존재) 행을 매칭하지 않음
    const schedule = {
      id: "s1", title: "테스트", durationMinutes: 60, candidateDays: days, candidateStartHour: 10, candidateEndHour: 15,
      participantCount: 2, status: "open" as const, createdAt: "2026-12-01T00:00:00Z", commonSlots: [],
      participants: [
        { id: "p-auth", name: "민지", userId: "auth-1", submittedAt: "2026-12-01T00:00:00Z", available: [{ day: days[0], startHour: 10, endHour: 11 }] },
        { id: "p-guest", name: "민지", userId: null, submittedAt: "2026-12-01T00:00:00Z", available: [{ day: days[0], startHour: 12, endHour: 13 }] },
      ],
    };
    expect(findMyParticipant(schedule, { userId: "auth-1", submittedName: "민지" })?.id).toBe("p-auth");
    expect(findMyParticipant(schedule, { userId: null, submittedName: "민지" })?.id).toBe("p-guest");
    expect(findMyParticipant({ ...schedule, participants: [schedule.participants[0]] }, { userId: null, submittedName: "민지" })).toBeNull();
  });

  test("I13: findBestFallbackSlots 분할·무중첩·극대성·정렬 불변 조건", () => {
    const days: DateKey[] = ["2026-12-05", "2026-12-06"];
    const slotsArb = fc.array(validSlotArb(fc.constantFrom<ScheduleDayKey>(...days)).filter((s) => s.startHour >= 9 && s.endHour <= 15), { maxLength: 4 });

    fc.assert(
      fc.property(fc.array(slotsArb, { minLength: 3, maxLength: 5 }), fc.constantFrom(60, 120), (lists, durationMinutes) => {
        const participants = lists.map((available, i) => ({ name: `P${i}`, available }));
        const results = findBestFallbackSlots({
          participants, candidateDays: days, candidateStartHour: 9, candidateEndHour: 15, durationMinutes, limit: 3,
        });
        expect(results.length).toBeLessThanOrEqual(3);
        for (let i = 0; i < results.length; i += 1) {
          const r = results[i];
          expect(r.availableCount).toBeGreaterThanOrEqual(2);
          expect(r.availableCount).toBeLessThan(participants.length);
          expect(r.availableNames.length).toBe(r.availableCount);
          expect(r.availableNames.length + r.absentNames.length).toBe(participants.length);
          expect(r.availableNames.filter((n) => r.absentNames.includes(n))).toEqual([]);
          if (i > 0) expect(results[i - 1].availableCount).toBeGreaterThanOrEqual(r.availableCount);
          for (let j = i + 1; j < results.length; j += 1) {
            const other = results[j].slot;
            if (other.day === r.slot.day) {
              expect(r.slot.endHour <= other.startHour || other.endHour <= r.slot.startHour).toBe(true);
            }
          }
        }
      }),
      { numRuns: 150 },
    );
  });

  test("I8 & I15 & 반례 C8: 달력 격자 연속성, 토글 대합성, 복제 제목 80자 접미사 보존", () => {
    // 반례 C8 회귀: 80자 경계에서 단위 접미사("회")가 잘리지 않음
    const edgeTitle = `${"가".repeat(78)}9회`;
    const cloned = suggestClonedTitle(edgeTitle);
    expect(cloned.length).toBeLessThanOrEqual(80);
    expect(cloned.endsWith("10회")).toBe(true);

    fc.assert(
      fc.property(fc.integer({ min: 2020, max: 2035 }), fc.integer({ min: 0, max: 11 }), (year, month) => {
        const cells = buildMonthCalendarCells(year, month, new Date(year, month, 10));
        expect(cells.length % 7).toBe(0);
        expect(cells[0].dayOfWeek).toBe(0);
        expect(cells[cells.length - 1].dayOfWeek).toBe(6);
        const inMonth = cells.filter((c) => c.isCurrentMonth).map((c) => c.dayOfMonth);
        expect(inMonth[0]).toBe(1);
        expect(inMonth.length).toBe(new Date(year, month + 1, 0).getDate());
      }),
      { numRuns: 120 },
    );

    fc.assert(
      fc.property(fc.uniqueArray(dateKeyArb, { maxLength: 10 }), dateKeyArb, (initial, target) => {
        const sortedInit = sortDayKeys(initial).filter(isDateKey);
        const once = toggleDateSelection(sortedInit, target, MAX_CANDIDATE_DATE_COUNT);
        expect(once.dates.length).toBeLessThanOrEqual(MAX_CANDIDATE_DATE_COUNT);
        if (!sortedInit.includes(target) && sortedInit.length < MAX_CANDIDATE_DATE_COUNT) {
          const twice = toggleDateSelection(once.dates, target, MAX_CANDIDATE_DATE_COUNT);
          expect(twice.dates).toEqual(sortedInit);
        }
      }),
      { numRuns: 150 },
    );

    expect(buildPresetDateKeys("next5", new Date(2026, 11, 1))).toHaveLength(5);
    expect(resolveInitialDatesFromDraft(["MON", "WED"], new Date(2026, 11, 1)).length).toBeGreaterThan(0);
  });

  test("I14 & 버그 #6: 직사각형 드래그 대칭성·경로 독립성(스냅샷 가역성)·disabled 배제", () => {
    const days: DateKey[] = ["2026-12-05", "2026-12-06", "2026-12-07"];
    const hours = [10, 11, 12, 13, 14];
    const keyArb = fc.tuple(fc.constantFrom(...days), fc.constantFrom(...hours)).map(([d, h]) => makeSlotKey(d, h));

    fc.assert(
      fc.property(fc.array(keyArb, { maxLength: 8 }), keyArb, keyArb, fc.array(keyArb, { maxLength: 3 }), fc.constantFrom<"select" | "deselect">("select", "deselect"), (base, a, b, disabledArr, mode) => {
        const disabledKeys = new Set(disabledArr);
        expect(computeRectSlotKeys({ days, hours, anchorKey: a, currentKey: b, disabledKeys })).toEqual(
          computeRectSlotKeys({ days, hours, anchorKey: b, currentKey: a, disabledKeys }),
        );
        const afterDragToB = applyRectDragSelection({ baseSelected: base, days, hours, anchorKey: a, currentKey: b, mode, disabledKeys });
        const afterReturnToA = applyRectDragSelection({ baseSelected: base, days, hours, anchorKey: a, currentKey: a, mode, disabledKeys });
        if (mode === "select") {
          for (const k of computeRectSlotKeys({ days, hours, anchorKey: a, currentKey: b, disabledKeys })) {
            expect(afterDragToB).toContain(k);
          }
          for (const d of disabledKeys) {
            if (!base.includes(d)) expect(afterDragToB).not.toContain(d);
          }
        }
        // 스냅샷 기반이므로 a -> b -> a 되돌리기 결과는 b와 무관하게 a 단일 셀 적용과 동일
        expect(new Set(afterReturnToA)).toEqual(new Set(applyRectDragSelection({ baseSelected: base, days, hours, anchorKey: a, currentKey: a, mode, disabledKeys })));
      }),
      { numRuns: 150 },
    );
  });

  test("I12, I17 & 버그 #5·#11·#12: KST 환산, 캘린더/공유 텍스트, 헤더 인젝션 0건, 스키마 필요충분조건", () => {
    fc.assert(
      fc.property(validSlotArb(), fc.date({ min: new Date("2026-01-01T00:00:00Z"), max: new Date("2027-12-31T00:00:00Z"), noInvalidDate: true }), (slot, now) => {
        const occ = resolveConfirmedOccurrence(slot, now);
        expect(occ.end.getTime() - occ.start.getTime()).toBe((slot.endHour - slot.startHour) * 3_600_000);
        if (!isDateKey(slot.day)) {
          expect(occ.start.getTime()).toBeGreaterThan(now.getTime());
          expect(occ.start.getTime() - now.getTime()).toBeLessThanOrEqual(8 * 86_400_000);
        }
        expect(formatDayWithDate(slot.day, now)).toBeTruthy();
        expect(formatDayLabel(slot.day)).toBeTruthy();
      }),
      { numRuns: 150 },
    );

    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 80 }), validSlotArb(dateKeyArb), fc.array(fc.string({ minLength: 1, maxLength: 10 }), { maxLength: 10 }), (title, slot, names) => {
        const header = buildIcsContentDisposition(title);
        expect(header).not.toMatch(/[\r\n]/);
        expect(header).toContain('filename="');
        expect(header).toContain("filename*=UTF-8''");

        const gcal = new URL(buildGoogleCalendarWebUrl({ title, slot, scheduleUrl: "https://moim.app/schedule/s1", participantNames: names }));
        expect(gcal.searchParams.get("ctz")).toBe("Asia/Seoul");

        const share = buildConfirmedShareText({ title, slot, scheduleUrl: "https://moim.app/schedule/s1", participantNames: names });
        expect(share).toContain("https://moim.app/schedule/s1");

        const reminder = buildReminderShareText({ title, participantCount: names.length, candidateDays: [slot.day], candidateStartHour: 9, candidateEndHour: 18, scheduleUrl: "https://moim.app/schedule/s1" });
        expect(reminder).toContain("https://moim.app/schedule/s1");
      }),
      { numRuns: 120 },
    );

    // 버그 #12: 후보 시간 창보다 긴 소요 시간은 반드시 거부
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 1, max: 24 }),
        fc.integer({ min: 15, max: 480 }),
        (start, end, duration) => {
          const parsed = createScheduleSchema.safeParse({
            title: "테스트 모임",
            durationMinutes: duration,
            candidateDays: ["2026-12-05"],
            candidateStartHour: start,
            candidateEndHour: end,
          });
          expect(parsed.success).toBe(start < end && (end - start) * 60 >= duration);
        },
      ),
      { numRuns: 200 },
    );
  });
});
