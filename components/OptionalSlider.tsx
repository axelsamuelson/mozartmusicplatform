"use client";

import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

/**
 * Slider that can be "not set". While unset the thumb and fill are hidden and
 * the first touch/click sets the value under the pointer, so any value
 * (including the midpoint) can be picked in one tap.
 */
export function OptionalSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled,
  className,
  hint = "Tap to set",
  "aria-label": ariaLabel,
}: {
  value: number | null;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  /** Shown on the bar while unset. */
  hint?: string;
  "aria-label"?: string;
}) {
  const unset = value == null;
  const placeholder = Math.round((min + max) / 2);

  return (
    <div
      className="relative"
      onPointerDownCapture={(e) => {
        if (!unset || disabled) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const raw = min + fraction * (max - min);
        onChange(Math.min(max, Math.max(min, Math.round(raw / step) * step)));
      }}
    >
      <Slider
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={[value ?? placeholder]}
        onValueChange={(v) => {
          const next = v[0];
          if (typeof next === "number") onChange(next);
        }}
        disabled={disabled}
        className={cn(
          className,
          unset &&
            "[&_[data-slot=slider-range]]:opacity-0 [&_[data-slot=slider-thumb]]:opacity-0 [&_[data-slot=slider-track]]:bg-wam/10 [&_[data-slot=slider-track]]:outline-1 [&_[data-slot=slider-track]]:outline-wam/50 [&_[data-slot=slider-track]]:outline-dashed",
        )}
      />
      {unset && !disabled ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span className="flex items-center gap-1.5 rounded-full border border-wam/50 bg-black/85 px-2.5 py-0.5 text-[11px] font-semibold text-wam shadow-[0_0_12px_rgba(29,185,84,0.25)] motion-safe:animate-pulse">
            <svg viewBox="0 0 16 16" className="size-3 fill-current" aria-hidden>
              <path d="M6 1.5a1.5 1.5 0 0 1 3 0V7l3.2.6a2 2 0 0 1 1.6 2.3l-.6 3.4A2 2 0 0 1 11.2 15H7.6a2 2 0 0 1-1.6-.8L2.8 9.9a1.3 1.3 0 0 1 2-1.6L6 9.6z" />
            </svg>
            {hint}
          </span>
        </span>
      ) : null}
    </div>
  );
}
