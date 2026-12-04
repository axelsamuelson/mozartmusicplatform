"use client";

import { useMemo, useState } from "react";

import { OptionalSlider } from "@/components/OptionalSlider";
import {
  comboDescriptor,
  intensityLabel,
  scaleValueColorClass,
  tempoLabel,
} from "@/lib/ratings/tempoIntensityUi";
import { sectionHeading } from "@/lib/wamUi";
import { cn } from "@/lib/utils";

export interface TempoIntensitySliderProps {
  tempo: number | null;
  intensity: number | null;
  onChange: (tempo: number | null, intensity: number | null) => void;
  disabled?: boolean;
  variant?: "default" | "dialog" | "compact";
  /** When true, only intensity is shown until the user expands tempo. */
  intensityFirst?: boolean;
}

function clampScale(v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.min(10, Math.max(1, Math.round(v)));
}

function ScaleRow({
  label,
  value,
  onValueChange,
  onClear,
  valueLabel,
  disabled,
  compact,
}: {
  label: string;
  value: number | null;
  onValueChange: (v: number) => void;
  onClear: () => void;
  valueLabel: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col", compact ? "gap-1.5" : "gap-1.5 md:gap-2")}>
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "font-medium uppercase tracking-wider text-white/50",
            compact ? "text-[10px]" : "text-[10px] md:text-xs",
          )}
        >
          {label}
        </span>
        <span className="flex items-baseline gap-2">
          {value != null ? (
            <button
              type="button"
              disabled={disabled}
              onClick={onClear}
              className="text-[10px] font-medium uppercase tracking-wide text-white/35 transition-colors hover:text-white/70"
            >
              Clear
            </button>
          ) : null}
          <span
            className={cn(
              "font-bold tabular-nums",
              compact ? "text-lg" : "text-xl md:text-2xl",
              value != null ? scaleValueColorClass(value) : "text-white/25",
            )}
          >
            {value ?? "–"}
          </span>
        </span>
      </div>
      <OptionalSlider
        aria-label={label}
        hint={`Tap to set ${label.toLowerCase()}`}
        min={1}
        max={10}
        value={value}
        onChange={onValueChange}
        disabled={disabled}
        className={cn(
          "py-1 [&_[data-slot=slider-track]]:h-1.5 [&_[data-slot=slider-track]]:bg-slate-700/80",
          "[&_[data-slot=slider-range]]:bg-gradient-to-r [&_[data-slot=slider-range]]:from-slate-500 [&_[data-slot=slider-range]]:to-wam",
          "[&_[data-slot=slider-thumb]]:size-4 [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:bg-wam",
        )}
      />
      <p
        className={cn(
          value != null ? "text-white/40" : "font-medium text-wam/80",
          compact ? "text-[10px]" : "text-[11px] md:text-xs",
        )}
      >
        {value != null ? valueLabel : `Not rated yet · tap anywhere on the bar`}
      </p>
    </div>
  );
}

export function TempoIntensitySlider({
  tempo,
  intensity,
  onChange,
  disabled,
  variant = "default",
  intensityFirst = false,
}: TempoIntensitySliderProps) {
  const isDialog = variant === "dialog";
  const compact = variant === "compact";

  const tempoVal = clampScale(tempo);
  const intensityVal = clampScale(intensity);

  const [tempoOpen, setTempoOpen] = useState(false);
  const showTempo = !intensityFirst || tempoOpen || tempo != null;

  const combo = useMemo(
    () =>
      tempoVal != null && intensityVal != null
        ? comboDescriptor(tempoVal, intensityVal)
        : null,
    [tempoVal, intensityVal],
  );

  function setTempo(next: number) {
    onChange(next, intensity);
  }

  function setIntensity(next: number) {
    onChange(tempo, next);
  }

  return (
    <div className={cn("flex flex-col", compact ? "gap-3" : isDialog ? "gap-5" : "gap-4 md:gap-6")}>
      {!compact && !isDialog ? (
        <div className="flex flex-col gap-0.5 md:gap-1">
          <span className={sectionHeading}>
            {showTempo ? "Tempo & intensity" : "Intensity"}
          </span>
          <p className="hidden text-xs leading-relaxed text-white/55 md:block">
            {showTempo
              ? "How fast and how intense does this track feel? Used to suggest moment tags."
              : "How intense does this track feel?"}
          </p>
        </div>
      ) : null}

      <div
        className={cn(
          "grid",
          compact
            ? "gap-3"
            : showTempo
              ? isDialog
                ? "grid-cols-1 gap-5"
                : "grid-cols-2 gap-3 md:gap-5"
              : "grid-cols-1 gap-3",
        )}
      >
        {showTempo ? (
          <ScaleRow
            label="Tempo"
            value={tempoVal}
            onValueChange={setTempo}
            onClear={() => onChange(null, intensity)}
            valueLabel={tempoVal != null ? tempoLabel(tempoVal) : ""}
            disabled={disabled}
            compact={compact || !isDialog}
          />
        ) : null}

        <ScaleRow
          label="Intensity"
          value={intensityVal}
          onValueChange={setIntensity}
          onClear={() => onChange(tempo, null)}
          valueLabel={intensityVal != null ? intensityLabel(intensityVal) : ""}
          disabled={disabled}
          compact={compact || !isDialog}
        />
      </div>

      {intensityFirst && !showTempo ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setTempoOpen(true)}
          className="self-start text-xs font-medium text-white/50 transition-colors hover:text-white/80 disabled:opacity-50"
        >
          + Add tempo
        </button>
      ) : null}

      {showTempo && combo ? (
        <div className="flex justify-center">
          <span
            className={cn(
              "inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
              combo.pillClass,
            )}
          >
            {combo.label}
          </span>
        </div>
      ) : null}
    </div>
  );
}
