"use client";

import {
  comboDescriptor,
  intensityLabel,
  scaleValueBgClass,
  scaleValueColorClass,
  tempoLabel,
} from "@/lib/ratings/tempoIntensityUi";
import { cn } from "@/lib/utils";

function isScale(v: number | null | undefined): v is number {
  return typeof v === "number" && v >= 1 && v <= 10;
}

function Meter({ value, symbol }: { value: number; symbol: string }) {
  const fill = scaleValueBgClass(value);
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="w-2.5 text-center text-[10px] leading-none text-white/45">
        {symbol}
      </span>
      <span aria-hidden className="flex items-center gap-[2px]">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-[7px] w-[5px] rounded-[1.5px] transition-colors duration-300",
              i < value ? fill : "bg-white/10",
            )}
            style={i < value ? { opacity: 0.45 + (0.55 * (i + 1)) / value } : undefined}
          />
        ))}
      </span>
      <span
        aria-hidden
        className={cn(
          "w-4 text-right text-[11px] font-semibold leading-none tabular-nums",
          scaleValueColorClass(value),
        )}
      >
        {value}
      </span>
    </span>
  );
}

/**
 * Tempo/intensity of the now-playing rating, shown in the Player.
 * `full` = combo label + two segmented meters (desktop); `compact` = tiny pill;
 * `overlay` = strip across the bottom of the cover art (mobile, never covers text).
 */
export function NowPlayingTempoIntensity({
  tempo,
  intensity,
  variant,
  onClick,
  className,
}: {
  tempo: number | null | undefined;
  intensity: number | null | undefined;
  variant: "full" | "compact" | "overlay";
  onClick?: () => void;
  className?: string;
}) {
  const hasTempo = isScale(tempo);
  const hasIntensity = isScale(intensity);
  if (!hasTempo && !hasIntensity) return null;

  const label = [
    hasTempo ? `Tempo ${tempo} (${tempoLabel(tempo)})` : null,
    hasIntensity ? `intensity ${intensity} (${intensityLabel(intensity)})` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const combo = hasTempo && hasIntensity ? comboDescriptor(tempo, intensity) : null;

  if (variant === "overlay") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={cn(
          "absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/90 via-black/75 to-black/0 pt-1.5 pb-px text-[9px] font-bold leading-none tabular-nums",
          className,
        )}
      >
        {hasTempo ? <span className={scaleValueColorClass(tempo)}>♩{tempo}</span> : null}
        {hasIntensity ? (
          <span className={scaleValueColorClass(intensity)}>⚡{intensity}</span>
        ) : null}
      </button>
    );
  }

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-1.5 py-px text-[10px] font-semibold leading-tight tabular-nums",
          className,
        )}
      >
        {hasTempo ? (
          <span className={scaleValueColorClass(tempo)}>
            <span aria-hidden className="mr-px font-normal text-white/45">
              ♩
            </span>
            {tempo}
          </span>
        ) : null}
        {hasIntensity ? (
          <span className={scaleValueColorClass(intensity)}>
            <span aria-hidden className="mr-px font-normal text-white/45">
              ⚡
            </span>
            {intensity}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "group/ti flex shrink-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-left transition-colors hover:border-white/20 hover:bg-white/[0.07]",
        className,
      )}
    >
      {combo ? (
        <span
          className={cn(
            "self-start rounded-full border px-1.5 py-px text-[9px] font-semibold uppercase leading-tight tracking-wider",
            combo.pillClass,
          )}
        >
          {combo.label}
        </span>
      ) : null}
      {hasTempo ? <Meter value={tempo} symbol="♩" /> : null}
      {hasIntensity ? <Meter value={intensity} symbol="⚡" /> : null}
    </button>
  );
}
