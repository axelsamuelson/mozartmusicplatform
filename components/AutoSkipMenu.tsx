"use client";

import { Check, ChevronDown, FastForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import {
  describeAutoSkip,
  filtersActive,
  rangeActive,
  type AutoSkipSettings,
  type ScaleRange,
} from "@/lib/playback/autoSkipRated";
import type { MomentTagRow } from "@/lib/types/ratings";
import { cn } from "@/lib/utils";

let momentTagsCache: MomentTagRow[] | null = null;

function useMomentTags(load: boolean): MomentTagRow[] {
  const [tags, setTags] = useState<MomentTagRow[]>(momentTagsCache ?? []);
  useEffect(() => {
    if (!load || momentTagsCache) return;
    let cancelled = false;
    fetch("/api/tags")
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as { moment_tags?: MomentTagRow[] };
        momentTagsCache = body.moment_tags ?? [];
        if (!cancelled) setTags(momentTagsCache);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [load]);
  return tags;
}

function CheckRow({
  checked,
  disabled,
  onChange,
  children,
  sub,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  sub?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-40",
        sub ? "pl-7 text-white/75" : "text-white/90",
      )}
    >
      <span
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded border",
          checked ? "border-wam bg-wam text-black" : "border-white/30",
        )}
      >
        {checked ? <Check className="size-3" strokeWidth={3} /> : null}
      </span>
      {children}
    </button>
  );
}

function RangeRow({
  label,
  min,
  max,
  value,
  onChange,
  disabled,
}: {
  label: string;
  min: number;
  max: number;
  value: ScaleRange;
  onChange: (r: ScaleRange) => void;
  disabled?: boolean;
}) {
  const lo = value.min ?? min;
  const hi = value.max ?? max;
  const active = rangeActive(value);
  return (
    <div className="flex flex-col gap-2 px-2 py-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-white/70">{label}</span>
        <span className={cn("tabular-nums", active ? "font-semibold text-wam" : "text-white/35")}>
          {active ? `keep ${lo}–${hi}` : "any"}
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={1}
        minStepsBetweenThumbs={0}
        value={[lo, hi]}
        disabled={disabled}
        onValueChange={([a, b]) =>
          onChange({
            min: a == null || a <= min ? null : a,
            max: b == null || b >= max ? null : b,
          })
        }
        className={cn(!active && "opacity-60")}
      />
    </div>
  );
}

export function AutoSkipMenu({
  settings,
  onChange,
  suspended,
  disabledReason,
}: {
  settings: AutoSkipSettings;
  onChange: (patch: Partial<AutoSkipSettings>) => void;
  suspended: boolean;
  /** Shown when auto-skip can't run right now (e.g. Live Session). */
  disabledReason?: string | null;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const momentTags = useMomentTags(filtersOpen);
  const on = settings.enabled;
  const off = !on;
  const filterCount =
    Number(rangeActive(settings.score)) +
    Number(rangeActive(settings.tempo)) +
    Number(rangeActive(settings.intensity)) +
    settings.notForMomentIds.length;
  const title = disabledReason
    ? `${describeAutoSkip(settings)} · ${disabledReason}`
    : suspended
      ? "Auto-skip paused: too many skips in a row"
      : describeAutoSkip(settings);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Auto-skip settings"
          title={title}
          className={cn(
            "relative size-9 rounded-full hover:bg-white/10",
            on && !disabledReason && !suspended
              ? "text-wam hover:text-wam"
              : "text-white/70 hover:text-white",
          )}
        >
          <FastForward className={cn("size-4", on && "fill-current")} />
          {on ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-1.5 right-1.5 size-1.5 rounded-full",
                disabledReason || suspended ? "bg-amber-300" : "bg-wam",
              )}
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={10}
        collisionPadding={8}
        className="z-[80] flex max-h-[min(34rem,calc(100dvh-8rem))] w-80 flex-col gap-1 overflow-y-auto border-white/10 bg-black/95 p-2 text-white backdrop-blur-xl"
      >
        <div className="flex items-center justify-between px-2 pt-1 pb-2">
          <span className="text-sm font-semibold">Auto-skip</span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => onChange({ enabled: !on })}
            className={cn(
              "relative h-5 w-9 rounded-full transition-colors",
              on ? "bg-wam" : "bg-white/20",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-4 rounded-full bg-white transition-transform",
                on ? "translate-x-4" : "translate-x-0.5",
              )}
            />
          </button>
        </div>

        <CheckRow
          checked={settings.skipRated}
          disabled={off}
          onChange={(v) => onChange({ skipRated: v })}
        >
          Skip tracks I&apos;ve already rated
        </CheckRow>
        <p className="pl-9 text-[11px] text-white/40">Only if the rating also has</p>
        <CheckRow
          sub
          checked={settings.requireTempo}
          disabled={off || !settings.skipRated}
          onChange={(v) => onChange({ requireTempo: v })}
        >
          ♩ Tempo
        </CheckRow>
        <CheckRow
          sub
          checked={settings.requireIntensity}
          disabled={off || !settings.skipRated}
          onChange={(v) => onChange({ requireIntensity: v })}
        >
          ⚡ Intensity
        </CheckRow>
        <CheckRow
          sub
          checked={settings.requireGenre}
          disabled={off || !settings.skipRated}
          onChange={(v) => onChange({ requireGenre: v })}
        >
          # Genre
        </CheckRow>

        <div className="mt-1 border-t border-white/10 pt-1">
          <button
            type="button"
            aria-expanded={filtersOpen}
            disabled={off}
            onClick={() => setFiltersOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-white/90 transition-colors hover:bg-white/[0.06] disabled:opacity-40"
          >
            Filters
            {filterCount > 0 ? (
              <span className="rounded-full bg-wam/15 px-1.5 py-px text-[10px] font-semibold tabular-nums text-wam">
                {filterCount}
              </span>
            ) : null}
            <span className="flex-1 truncate text-xs font-normal text-white/40">
              {filterCount > 0 ? "" : "score, tempo, intensity, moments"}
            </span>
            <ChevronDown
              aria-hidden
              className={cn("size-4 text-white/40 transition-transform", filtersOpen && "rotate-180")}
            />
          </button>
          {filtersOpen && on ? (
            <div className="flex flex-col gap-2 pt-1 pb-1">
              <p className="px-2 text-[11px] leading-snug text-white/40">
                Rated tracks outside these ranges are skipped. Unrated tracks always play.
              </p>
              <RangeRow
                label="Score"
                min={0}
                max={100}
                value={settings.score}
                onChange={(score) => onChange({ score })}
              />
              <RangeRow
                label="♩ Tempo"
                min={1}
                max={10}
                value={settings.tempo}
                onChange={(tempo) => onChange({ tempo })}
              />
              <RangeRow
                label="⚡ Intensity"
                min={1}
                max={10}
                value={settings.intensity}
                onChange={(intensity) => onChange({ intensity })}
              />
              <div className="flex flex-col gap-1.5 px-2 pt-1">
                <span className="text-xs font-medium text-white/70">
                  Skip tracks marked <span className="text-rose-300">⊘ not for</span>
                </span>
                {momentTags.length === 0 ? (
                  <span className="text-[11px] text-white/35">Loading moments…</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {momentTags.map((t) => {
                      const sel = settings.notForMomentIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            onChange({
                              notForMomentIds: sel
                                ? settings.notForMomentIds.filter((x) => x !== t.id)
                                : [...settings.notForMomentIds, t.id],
                            })
                          }
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                            sel
                              ? "border-rose-400/70 bg-rose-500/20 text-rose-200"
                              : "border-white/15 text-white/60 hover:border-white/30 hover:text-white",
                          )}
                        >
                          {sel ? "⊘ " : ""}
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {filtersActive(settings) ? (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      score: { min: null, max: null },
                      tempo: { min: null, max: null },
                      intensity: { min: null, max: null },
                      notForMomentIds: [],
                    })
                  }
                  className="self-start px-2 text-[11px] font-medium text-white/45 hover:text-white"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <p className="border-t border-white/10 px-2 pt-2 pb-1 text-[11px] leading-snug text-white/40">
          {disabledReason ??
            (suspended
              ? "Paused after many skips in a row. Change a setting to resume."
              : `${describeAutoSkip(settings)}. Saved on this device.`)}
        </p>
      </PopoverContent>
    </Popover>
  );
}
