"use client";

import { useCallback, useEffect, useRef } from "react";

const DEFAULT_DELAY_MS = 500;
const MOVE_TOLERANCE_PX = 10;

/**
 * Long-press (touch or mouse hold) plus right-click. Returns handlers to spread
 * on the element and a `wasLongPress()` check so the trailing click can be ignored.
 */
export function useLongPress(onLongPress: () => void, delayMs = DEFAULT_DELAY_MS) {
  const timerRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const cbRef = useRef(onLongPress);
  useEffect(() => {
    cbRef.current = onLongPress;
  });

  const clear = useCallback(() => {
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    startRef.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const fire = useCallback(() => {
    firedRef.current = true;
    try {
      navigator.vibrate?.(12);
    } catch {
      /* not supported */
    }
    cbRef.current();
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      firedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        fire();
      }, delayMs);
    },
    [delayMs, fire],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const s = startRef.current;
      if (!s) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE_PX) clear();
    },
    [clear],
  );

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      // Touch long-press already fired; right-click on desktop fires here.
      if (!firedRef.current) fire();
      clear();
    },
    [clear, fire],
  );

  /** True once per long-press: call in onClick and bail out if it returns true. */
  const wasLongPress = useCallback(() => {
    if (!firedRef.current) return false;
    firedRef.current = false;
    return true;
  }, []);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clear,
      onPointerLeave: clear,
      onPointerCancel: clear,
      onContextMenu,
    },
    wasLongPress,
  };
}
