"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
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

export function useGridDragSelection(options: UseGridDragSelectionOptions) {
  const { days, hours, disabledKeys } = options;
  const [dragState, setDragState] = useState<{ mode: DragSelectionMode; anchorKey: string; currentKey: string } | null>(null);
  const sessionRef = useRef<DragSession | null>(null);
  const latestRef = useRef(options);
  latestRef.current = options;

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

  const applyRange = (session: DragSession, currentKey: string) => {
    const cur = latestRef.current;
    cur.onChange(
      applyRectDragSelection({
        baseSelected: session.baseSelected,
        days: cur.days,
        hours: cur.hours,
        anchorKey: session.anchorKey,
        currentKey,
        mode: session.mode,
        disabledKeys: cur.disabledKeys,
      }),
    );
  };

  const handleCellPointerDown = useCallback((event: PointerEvent<HTMLElement>, key: string) => {
    const cur = latestRef.current;
    if ((event.pointerType === "mouse" && event.button !== 0) || cur.disabledKeys?.has(key)) return;
    event.preventDefault();
    const mode: DragSelectionMode = cur.selected.includes(key) ? "deselect" : "select";
    const session: DragSession = { mode, anchorKey: key, currentKey: key, baseSelected: [...cur.selected], pointerId: event.pointerId };
    sessionRef.current = session;
    setDragState({ mode, anchorKey: key, currentKey: key });
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch {}
    if (event.pointerType === "touch") {
      try { navigator.vibrate?.(8); } catch {}
    }
    applyRange(session, key);
  }, []);

  const handleCellPointerMove = useCallback((event: PointerEvent<HTMLElement>, fallbackKey?: string) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const pointedKey = resolveSlotKeyFromPoint(event.clientX, event.clientY) ?? fallbackKey ?? null;
    if (!pointedKey || pointedKey === session.currentKey) return;
    session.currentKey = pointedKey;
    setDragState({ mode: session.mode, anchorKey: session.anchorKey, currentKey: pointedKey });
    applyRange(session, pointedKey);
  }, []);

  const handleCellPointerUp = useCallback((event: PointerEvent<HTMLElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {}
    endDrag();
  }, [endDrag]);

  const handleCellKeyDown = useCallback((event: KeyboardEvent<HTMLElement>, key: string) => {
    const cur = latestRef.current;
    if ((event.key !== "Enter" && event.key !== " ") || cur.disabledKeys?.has(key)) return;
    event.preventDefault();
    cur.onChange(cur.selected.includes(key) ? cur.selected.filter((k) => k !== key) : [...cur.selected, key]);
  }, []);

  const activeRangeKeys = useMemo(
    () => (dragState ? new Set(computeRectSlotKeys({ days, hours, anchorKey: dragState.anchorKey, currentKey: dragState.currentKey, disabledKeys })) : new Set<string>()),
    [dragState, days, hours, disabledKeys],
  );
  const dragSummary = useMemo(
    () => (dragState ? formatDragRangeLabel({ days, hours, anchorKey: dragState.anchorKey, currentKey: dragState.currentKey, mode: dragState.mode }) : null),
    [dragState, days, hours],
  );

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
