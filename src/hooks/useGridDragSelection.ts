"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { ScheduleDayKey } from "@/types/schedule";
import {
  applyRectDragSelection,
  computeRectSlotKeys,
  formatDragRangeLabel,
  resolveSlotKeyFromPoint,
  type DragSelectionMode,
} from "@/lib/scheduling/grid-drag";

export interface UseGridDragSelectionOptions {
  days: readonly ScheduleDayKey[];
  hours: readonly number[];
  selected: readonly string[];
  onChange: (nextSelected: string[]) => void;
  disabledKeys?: ReadonlySet<string>;
}

interface DragSession {
  mode: DragSelectionMode;
  anchorKey: string;
  currentKey: string;
  baseSelected: string[];
  pointerId: number;
}

function triggerLightHaptic() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
    }
  } catch {
    // 햅틱 미지원 또는 권한 제한 환경에서는 조용히 무시
  }
}

/**
 * 모바일 터치·데스크톱 마우스·스타일러스를 Pointer Events로 단일화하고
 * 스냅샷 기반 직사각형 범위 드래그를 제공하는 공용 타임 그리드 훅.
 */
export function useGridDragSelection({
  days,
  hours,
  selected,
  onChange,
  disabledKeys,
}: UseGridDragSelectionOptions) {
  const [dragState, setDragState] = useState<{
    mode: DragSelectionMode;
    anchorKey: string;
    currentKey: string;
  } | null>(null);

  const sessionRef = useRef<DragSession | null>(null);
  const selectedRef = useRef<readonly string[]>(selected);
  const onChangeRef = useRef(onChange);
  const daysRef = useRef(days);
  const hoursRef = useRef(hours);
  const disabledRef = useRef(disabledKeys);

  selectedRef.current = selected;
  onChangeRef.current = onChange;
  daysRef.current = days;
  hoursRef.current = hours;
  disabledRef.current = disabledKeys;

  const endDrag = useCallback(() => {
    if (!sessionRef.current) return;
    sessionRef.current = null;
    setDragState(null);
  }, []);

  useEffect(() => {
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    window.addEventListener("blur", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", endDrag);
    };
  }, [endDrag]);

  const handleCellPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>, key: string) => {
      // 마우스 우클릭/중간 버튼 무시 (터치·펜은 button === 0)
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (disabledRef.current?.has(key)) return;

      // 모바일 터치 시 합성 mouse 이벤트 및 텍스트 선택 방지
      event.preventDefault();

      const currentSelected = selectedRef.current;
      const mode: DragSelectionMode = currentSelected.includes(key)
        ? "deselect"
        : "select";

      const session: DragSession = {
        mode,
        anchorKey: key,
        currentKey: key,
        baseSelected: [...currentSelected],
        pointerId: event.pointerId,
      };
      sessionRef.current = session;
      setDragState({ mode, anchorKey: key, currentKey: key });

      // 터치/펜 드래그가 그리드 바깥으로 나가도 pointermove/pointerup을 안정적으로 수신
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // 합성 이벤트(테스트 환경 등)에서 pointerId 미등록 시 안전 무시
      }

      if (event.pointerType === "touch") {
        triggerLightHaptic();
      }

      const next = applyRectDragSelection({
        baseSelected: session.baseSelected,
        days: daysRef.current,
        hours: hoursRef.current,
        anchorKey: key,
        currentKey: key,
        mode,
        disabledKeys: disabledRef.current,
      });
      onChangeRef.current(next);
    },
    [],
  );

  const handleCellPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>, fallbackKey?: string) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;

      const pointedKey =
        resolveSlotKeyFromPoint(event.clientX, event.clientY) ??
        fallbackKey ??
        null;
      if (!pointedKey || pointedKey === session.currentKey) return;

      session.currentKey = pointedKey;
      setDragState({
        mode: session.mode,
        anchorKey: session.anchorKey,
        currentKey: pointedKey,
      });

      const next = applyRectDragSelection({
        baseSelected: session.baseSelected,
        days: daysRef.current,
        hours: hoursRef.current,
        anchorKey: session.anchorKey,
        currentKey: pointedKey,
        mode: session.mode,
        disabledKeys: disabledRef.current,
      });
      onChangeRef.current(next);
    },
    [],
  );

  const handleCellPointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const session = sessionRef.current;
      if (!session || session.pointerId !== event.pointerId) return;
      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        }
      } catch {
        // 안전 무시
      }
      endDrag();
    },
    [endDrag],
  );

  const handleCellKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>, key: string) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      if (disabledRef.current?.has(key)) return;
      event.preventDefault();

      const currentSelected = selectedRef.current;
      const next = currentSelected.includes(key)
        ? currentSelected.filter((item) => item !== key)
        : [...currentSelected, key];
      onChangeRef.current(next);
    },
    [],
  );

  const activeRangeKeys = useMemo(() => {
    if (!dragState) return new Set<string>();
    return new Set(
      computeRectSlotKeys({
        days,
        hours,
        anchorKey: dragState.anchorKey,
        currentKey: dragState.currentKey,
        disabledKeys,
      }),
    );
  }, [dragState, days, hours, disabledKeys]);

  const dragSummary = useMemo(() => {
    if (!dragState) return null;
    return formatDragRangeLabel({
      days,
      hours,
      anchorKey: dragState.anchorKey,
      currentKey: dragState.currentKey,
      mode: dragState.mode,
    });
  }, [dragState, days, hours]);

  return {
    isDragging: dragState !== null,
    dragMode: dragState?.mode ?? null,
    activeRangeKeys,
    dragSummary,
    handleCellPointerDown,
    handleCellPointerMove,
    handleCellPointerUp,
    handleCellPointerCancel: endDrag,
    handleCellKeyDown,
  };
}
