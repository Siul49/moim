import { useState } from "react";
import { describe, expect, test, vi, afterEach } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
import type { DayCode } from "@/types/schedule";
import { useGridDragSelection } from "../useGridDragSelection";

const DAYS: DayCode[] = ["MON", "TUE", "WED"];
const HOURS = [10, 11, 12];

function TestGrid({
  initialSelected = [],
  disabledKeys,
}: {
  initialSelected?: string[];
  disabledKeys?: ReadonlySet<string>;
}) {
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const drag = useGridDragSelection({
    days: DAYS,
    hours: HOURS,
    selected,
    onChange: setSelected,
    disabledKeys,
  });

  return (
    <div>
      <div data-testid="selected">{selected.join(",")}</div>
      <div data-testid="summary">{drag.dragSummary ?? ""}</div>
      <div data-testid="dragging">{String(drag.isDragging)}</div>
      {DAYS.map((day) =>
        HOURS.map((hour) => {
          const key = `${day}-${hour}`;
          return (
            <div
              key={key}
              data-slot-key={key}
              data-active={String(drag.activeRangeKeys.has(key))}
              role="gridcell"
              tabIndex={0}
              aria-selected={selected.includes(key)}
              onPointerDown={(e) => drag.handleCellPointerDown(e, key)}
              onPointerMove={(e) => drag.handleCellPointerMove(e, key)}
              onPointerUp={drag.handleCellPointerUp}
              onPointerCancel={drag.handleCellPointerCancel}
              onKeyDown={(e) => drag.handleCellKeyDown(e, key)}
            >
              {key}
            </div>
          );
        }),
      )}
    </div>
  );
}

describe("useGridDragSelection", () => {
  const originalElementFromPoint = document.elementFromPoint;

  afterEach(() => {
    document.elementFromPoint = originalElementFromPoint;
  });

  test("단일 터치 탭은 이중 발화 없이 정확히 한 번 선택·해제 토글된다", () => {
    render(<TestGrid />);
    const cell = document.querySelector('[data-slot-key="MON-10"]') as HTMLElement;

    fireEvent.pointerDown(cell, { pointerId: 1, pointerType: "touch", button: 0 });
    fireEvent.pointerUp(cell, { pointerId: 1, pointerType: "touch", button: 0 });
    expect(screen.getByTestId("selected").textContent).toBe("MON-10");
    expect(screen.getByTestId("dragging").textContent).toBe("false");

    fireEvent.pointerDown(cell, { pointerId: 2, pointerType: "touch", button: 0 });
    fireEvent.pointerUp(cell, { pointerId: 2, pointerType: "touch", button: 0 });
    expect(screen.getByTestId("selected").textContent).toBe("");
  });

  test("터치 드래그로 대각선 확장 후 되돌리면 지나쳤던 칸이 원복되고 실시간 요약이 표시된다", () => {
    render(<TestGrid />);
    const startCell = document.querySelector('[data-slot-key="MON-10"]') as HTMLElement;
    const farCell = document.querySelector('[data-slot-key="TUE-12"]') as HTMLElement;
    const midCell = document.querySelector('[data-slot-key="TUE-11"]') as HTMLElement;

    fireEvent.pointerDown(startCell, { pointerId: 7, pointerType: "touch", button: 0 });
    expect(screen.getByTestId("summary").textContent).toBe(
      "월요일 · 10:00~11:00 선택 중",
    );

    // elementFromPoint가 TUE-12를 반환하도록 모킹 (터치 포인터 캡처 시나리오)
    document.elementFromPoint = vi.fn(() => farCell);
    fireEvent.pointerMove(startCell, {
      pointerId: 7,
      pointerType: "touch",
      clientX: 100,
      clientY: 200,
    });
    expect(screen.getByTestId("selected").textContent.split(",").sort()).toEqual(
      ["MON-10", "MON-11", "MON-12", "TUE-10", "TUE-11", "TUE-12"],
    );
    expect(screen.getByTestId("summary").textContent).toBe(
      "월~화 · 10:00~13:00 선택 중",
    );

    // 손가락을 TUE-11로 되돌림 -> MON-12, TUE-12 원복
    document.elementFromPoint = vi.fn(() => midCell);
    fireEvent.pointerMove(startCell, {
      pointerId: 7,
      pointerType: "touch",
      clientX: 100,
      clientY: 150,
    });
    expect(screen.getByTestId("selected").textContent.split(",").sort()).toEqual(
      ["MON-10", "MON-11", "TUE-10", "TUE-11"],
    );

    fireEvent.pointerUp(window, { pointerId: 7, pointerType: "touch" });
    expect(screen.getByTestId("dragging").textContent).toBe("false");
    expect(screen.getByTestId("summary").textContent).toBe("");
  });

  test("바쁜 시간(disabledKeys) 셀은 드래그 시작과 통과 모두에서 제외된다", () => {
    render(<TestGrid disabledKeys={new Set(["MON-11"])} />);
    const busyCell = document.querySelector('[data-slot-key="MON-11"]') as HTMLElement;
    const startCell = document.querySelector('[data-slot-key="MON-10"]') as HTMLElement;
    const endCell = document.querySelector('[data-slot-key="MON-12"]') as HTMLElement;

    // 바쁜 셀에서 드래그 시작 시도 -> 무시
    fireEvent.pointerDown(busyCell, { pointerId: 3, pointerType: "touch", button: 0 });
    expect(screen.getByTestId("dragging").textContent).toBe("false");
    expect(screen.getByTestId("selected").textContent).toBe("");

    // MON-10 -> MON-12 드래그 시 중간 MON-11 제외
    fireEvent.pointerDown(startCell, { pointerId: 4, pointerType: "touch", button: 0 });
    document.elementFromPoint = vi.fn(() => endCell);
    fireEvent.pointerMove(startCell, { pointerId: 4, pointerType: "touch" });
    fireEvent.pointerUp(startCell, { pointerId: 4, pointerType: "touch" });

    expect(screen.getByTestId("selected").textContent.split(",").sort()).toEqual(
      ["MON-10", "MON-12"],
    );
  });

  test("pointercancel 이벤트나 키보드 Enter/Space 토글도 정상 동작한다", () => {
    render(<TestGrid />);
    const cell = document.querySelector('[data-slot-key="WED-10"]') as HTMLElement;

    fireEvent.pointerDown(cell, { pointerId: 9, pointerType: "touch", button: 0 });
    expect(screen.getByTestId("dragging").textContent).toBe("true");
    fireEvent.pointerCancel(cell, { pointerId: 9, pointerType: "touch" });
    expect(screen.getByTestId("dragging").textContent).toBe("false");

    // 키보드 Space로 해제, Enter로 다시 선택
    fireEvent.keyDown(cell, { key: " " });
    expect(screen.getByTestId("selected").textContent).toBe("");
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(screen.getByTestId("selected").textContent).toBe("WED-10");
  });
});
