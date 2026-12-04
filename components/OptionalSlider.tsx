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
  "aria-label": ariaLabel,
}: {
  value: number | null;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const unset = value == null;
  const placeholder = Math.round((min + max) / 2);

  return (
    <div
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
            "[&_[data-slot=slider-range]]:opacity-0 [&_[data-slot=slider-thumb]]:opacity-0 [&_[data-slot=slider-track]]:bg-white/10 [&_[data-slot=slider-track]]:outline-1 [&_[data-slot=slider-track]]:outline-white/15 [&_[data-slot=slider-track]]:outline-dashed",
        )}
      />
    </div>
  );
}
