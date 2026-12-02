import { BaseCalendarAdapter } from "../adapter";
import type { TimeSlot, DayCode } from "@/types/schedule";
import type { CalendarEvent } from "@/types/calendar-event";
import { parseDateKey } from "@/lib/scheduling/format";

const DAY_OFFSET: Record<DayCode, number> = {
  MON: 0,
  TUE: 1,
  WED: 2,
  THU: 3,
  FRI: 4,
  SAT: 5,
  SUN: 6,
};

export interface ManualAdapterInput {
  slots: TimeSlot[];
  weekStart?: Date;
}

export class ManualCalendarAdapter extends BaseCalendarAdapter<
  ManualAdapterInput,
  { slot: TimeSlot; index: number; weekStart: Date }
> {
  readonly source = "manual";

  protected getExternalId(item: { slot: TimeSlot; index: number }): string {
    return `${item.index}:${item.slot.day}-${item.slot.startHour}-${item.slot.endHour}`;
  }

  protected getTitle(_item: unknown): string {
    return "가용";
  }

  protected getStartAt(item: { slot: TimeSlot; weekStart: Date }): Date {
    const parsedDate = parseDateKey(item.slot.day);
    if (parsedDate) {
      return new Date(
        parsedDate.year,
        parsedDate.month - 1,
        parsedDate.day,
        item.slot.startHour,
        0,
        0,
        0,
      );
    }
    return this.addHours(
      item.weekStart,
      DAY_OFFSET[item.slot.day as DayCode] * 24 + item.slot.startHour,
    );
  }

  protected getEndAt(item: { slot: TimeSlot; weekStart: Date }): Date {
    const parsedDate = parseDateKey(item.slot.day);
    if (parsedDate) {
      return new Date(
        parsedDate.year,
        parsedDate.month - 1,
        parsedDate.day,
        item.slot.endHour,
        0,
        0,
        0,
      );
    }
    return this.addHours(
      item.weekStart,
      DAY_OFFSET[item.slot.day as DayCode] * 24 + item.slot.endHour,
    );
  }

  protected getIsAllDay(_item: unknown): boolean {
    return false;
  }

  toCalendarEvents(raw: ManualAdapterInput): CalendarEvent[] {
    const weekStart = this.normalizeWeekStart(
      raw.weekStart ?? this.getThisMonday(),
    );
    return raw.slots.map((slot, index) => {
      if (
        slot.startHour < 0 ||
        slot.endHour > 24 ||
        slot.startHour >= slot.endHour
      ) {
        throw new Error(
          `유효하지 않은 가용 슬롯입니다: ${slot.day} ${slot.startHour}-${slot.endHour}`,
        );
      }
      return this.mapToCalendarEvent({ slot, index, weekStart });
    });
  }

  private addHours(base: Date, hours: number): Date {
    const next = new Date(base);
    next.setHours(next.getHours() + hours);
    return next;
  }

  /** 임의의 기준일을 그 주 월요일 0시로 정규화한다. */
  private normalizeWeekStart(input: Date): Date {
    const day = input.getDay(); // 0=Sun ... 6=Sat
    const diffFromMonday = (day + 6) % 7;
    const monday = new Date(input);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - diffFromMonday);
    return monday;
  }

  private getThisMonday(): Date {
    return this.normalizeWeekStart(new Date());
  }
}

export const manualAdapter = new ManualCalendarAdapter();

export interface ManualToFreeOptions {
  /** 기준 주의 월요일 0시 (호출자 timezone). 없으면 이번 주 월요일 사용. */
  weekStart?: Date;
}

export function manualSlotsToFreeEvents(
  slots: TimeSlot[],
  options: ManualToFreeOptions = {},
): CalendarEvent[] {
  return manualAdapter.toCalendarEvents({
    slots,
    weekStart: options.weekStart,
  });
}
