"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import type { PlaylistFiltersState } from "@/lib/playlist/playlistFilters";
import { VIBE_PRESETS } from "@/lib/playlist/tempoIntensityPresets";
import {
  intensityLabel,
  scaleValueColorClass,
  tempoLabel,
} from "@/lib/ratings/tempoIntensityUi";
import type {
  GenreTagRow,
  MomentSubcategory,
  MomentTagRow,
} from "@/lib/types/ratings";
import { sectionHeading } from "@/lib/wamUi";
import { cn } from "@/lib/utils";

const MOMENT_GROUPS: { key: MomentSubcategory; label: string }[] = [
  { key: "place", label: "Place" },
  { key: "occasion", label: "Occasion" },
  { key: "activity", label: "Activity" },
];

export type { PlaylistFiltersState };

const CURRENT_YEAR = new Date().getFullYear();
const MIN_RELEASE_YEAR = 1960;

export interface PlaylistBuilderProps {
  genreTags: GenreTagRow[];
  momentTags: MomentTagRow[];
  value: PlaylistFiltersState;
  onChange: (next: PlaylistFiltersState) => void;
  disabled?: boolean;
  className?: string;
}

function toggleString(arr: string[], v: string): string[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

function ScaleRangeRow({
  label,
  symbol,
  describe,
  min,
  max,
  onChange,
  disabled,
}: {
  label: string;
  symbol: string;
  describe: (v: number) => string;
  min: number | null;
  max: number | null;
  onChange: (min: number | null, max: number | null) => void;
  disabled?: boolean;
}) {
  const lo = min ?? 1;
  const hi = max ?? 10;
  const active = min != null || max != null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-white/60">
          <span aria-hidden className="text-sm text-white/45">
            {symbol}
          </span>
          {label}
        </span>
        {active ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null, null)}
            className="text-[10px] font-medium uppercase tracking-wide text-wam transition-colors hover:text-wam/80"
          >
            Clear
          </button>
        ) : (
          <span className="text-[10px] font-medium uppercase tracking-wide text-white/35">
            Any
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-1.5 text-sm tabular-nums">
        {active ? (
          <>
            <span className={cn("font-semibold", scaleValueColorClass(lo))}>{lo}</span>
            <span className="text-white/30">–</span>
            <span className={cn("font-semibold", scaleValueColorClass(hi))}>{hi}</span>
            <span className="ml-1 truncate text-xs text-white/45">
              {lo === hi ? describe(lo) : `${describe(lo)} to ${describe(hi).toLowerCase()}`}
            </span>
          </>
        ) : (
          <span className="text-xs text-white/40">No {label.toLowerCase()} limit</span>
        )}
      </div>
      <Slider
        min={1}
        max={10}
        step={1}
        minStepsBetweenThumbs={0}
        disabled={disabled}
        value={[lo, hi]}
        onValueChange={([a, b]) => {
          const nextLo = a ?? 1;
          const nextHi = b ?? 10;
          // Full range means "any" (keeps unrated tempo/intensity tracks).
          if (nextLo <= 1 && nextHi >= 10) onChange(null, null);
          else onChange(nextLo, nextHi);
        }}
        className={cn(!active && "opacity-60")}
      />
      <div aria-hidden className="flex justify-between px-0.5 text-[9px] tabular-nums text-white/25">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
    </div>
  );
}

function CollapsibleSection({
  title,
  summary,
  activeCount,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: string | null;
  activeCount: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
      >
        <span className="text-sm font-semibold text-white/90">{title}</span>
        {activeCount > 0 ? (
          <span className="rounded-full bg-wam/15 px-1.5 py-px text-[10px] font-semibold tabular-nums text-wam">
            {activeCount}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-xs text-white/40">
          {summary ?? "Any"}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-white/40 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? <div className="flex flex-col gap-3 px-3 pt-1 pb-3">{children}</div> : null}
    </section>
  );
}

function listSummary(items: string[]): string | null {
  if (items.length === 0) return null;
  if (items.length <= 3) return items.join(", ");
  return `${items.slice(0, 2).join(", ")} +${items.length - 2}`;
}

function YearRangeRow({
  min,
  max,
  onMinChange,
  onMaxChange,
  disabled,
}: {
  min: number | null;
  max: number | null;
  onMinChange: (v: number | null) => void;
  onMaxChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  const active = min != null || max != null;
  const minVal = min ?? MIN_RELEASE_YEAR;
  const maxVal = max ?? CURRENT_YEAR;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-white/50">
          Release year
        </span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (active) {
              onMinChange(null);
              onMaxChange(null);
            } else {
              onMinChange(MIN_RELEASE_YEAR);
              onMaxChange(CURRENT_YEAR);
            }
          }}
          className={cn(
            "text-[10px] font-medium uppercase tracking-wide transition-colors",
            active ? "text-wam" : "text-white/40 hover:text-white/60",
          )}
        >
          {active ? "Clear" : "Any year"}
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-white/45">
        Uses the track&apos;s album release year from Spotify. Tracks without year
        metadata are excluded when a year filter is active.
      </p>
      {active ? (
        <>
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>From {minVal}</span>
            <span>To {maxVal}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[10px] text-white/40">Earliest</p>
              <Slider
                min={MIN_RELEASE_YEAR}
                max={CURRENT_YEAR}
                step={1}
                disabled={disabled}
                value={[minVal]}
                onValueChange={([v]) => {
                  const next = v ?? MIN_RELEASE_YEAR;
                  onMinChange(next);
                  if (max != null && next > max) onMaxChange(next);
                }}
              />
            </div>
            <div>
              <p className="mb-1 text-[10px] text-white/40">Latest</p>
              <Slider
                min={MIN_RELEASE_YEAR}
                max={CURRENT_YEAR}
                step={1}
                disabled={disabled}
                value={[maxVal]}
                onValueChange={([v]) => {
                  const next = v ?? CURRENT_YEAR;
                  onMaxChange(next);
                  if (min != null && next < min) onMinChange(next);
                }}
              />
            </div>
          </div>
        </>
      ) : (
        <p className="text-[11px] text-white/40">All release years</p>
      )}
    </div>
  );
}

export function PlaylistBuilder({
  genreTags,
  momentTags,
  value,
  onChange,
  disabled,
  className,
}: PlaylistBuilderProps) {
  const vibeLabels = VIBE_PRESETS.filter((p) => value.filter_vibes.includes(p.id)).map(
    (p) => p.label,
  );

  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <section className="flex flex-col gap-2">
        <h3 className={sectionHeading}>Tempo &amp; intensity</h3>
        <p className="text-xs leading-relaxed text-white/55">
          Drag to set a range. Tracks without a tempo/intensity rating are excluded
          when a range is set.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ScaleRangeRow
            label="Tempo"
            symbol="♩"
            describe={tempoLabel}
            min={value.filter_tempo_min}
            max={value.filter_tempo_max}
            disabled={disabled}
            onChange={(min, max) =>
              onChange({ ...value, filter_tempo_min: min, filter_tempo_max: max })
            }
          />
          <ScaleRangeRow
            label="Intensity"
            symbol="⚡"
            describe={intensityLabel}
            min={value.filter_intensity_min}
            max={value.filter_intensity_max}
            disabled={disabled}
            onChange={(min, max) =>
              onChange({ ...value, filter_intensity_min: min, filter_intensity_max: max })
            }
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <label className={sectionHeading}>Score</label>
          <span className="text-sm tabular-nums text-white">
            {value.filter_min_score}
            <span className="text-white/35"> – </span>
            {value.filter_max_score ?? 100}
          </span>
        </div>
        <Slider
          disabled={disabled}
          min={0}
          max={100}
          step={1}
          minStepsBetweenThumbs={0}
          value={[value.filter_min_score, value.filter_max_score ?? 100]}
          onValueChange={([lo, hi]) =>
            onChange({
              ...value,
              filter_min_score: typeof lo === "number" ? lo : value.filter_min_score,
              // 100 = no upper limit.
              filter_max_score: typeof hi === "number" && hi < 100 ? hi : null,
            })
          }
        />
        <div className="flex justify-between text-[10px] text-white/35">
          <span>Min</span>
          <span>Max</span>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <YearRangeRow
          min={value.filter_release_year_min}
          max={value.filter_release_year_max}
          disabled={disabled}
          onMinChange={(v) => onChange({ ...value, filter_release_year_min: v })}
          onMaxChange={(v) => onChange({ ...value, filter_release_year_max: v })}
        />
      </section>

      <div className="flex flex-col gap-2">
        <CollapsibleSection
          title="Vibe"
          activeCount={value.filter_vibes.length}
          summary={listSummary(vibeLabels)}
        >
          <p className="text-xs leading-relaxed text-white/55">
            Presets for tempo + intensity. Select one or more (OR). Combines with
            the ranges above.
          </p>
          <div className="flex flex-wrap gap-2">
            {VIBE_PRESETS.map((preset) => {
              const on = value.filter_vibes.includes(preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...value,
                      filter_vibes: toggleString(value.filter_vibes, preset.id),
                    })
                  }
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200",
                    on
                      ? preset.pillClass
                      : "border-white/15 bg-white/5 text-white/50 hover:border-white/25 hover:text-white/80",
                    disabled && "pointer-events-none opacity-50",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Genres"
          activeCount={value.filter_genres.length}
          summary={listSummary(value.filter_genres)}
        >
          <p className="text-xs leading-relaxed text-white/55">
            If none are selected, all genres match. Otherwise a track must include at
            least one selected genre.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {genreTags.map((g) => {
              const on = value.filter_genres.includes(g.name);
              return (
                <Badge
                  key={g.id}
                  asChild
                  variant="outline"
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200 hover:scale-[1.02]",
                    on
                      ? "border-transparent bg-white text-black hover:bg-white"
                      : "border-white/20 bg-white/5 text-white/90 hover:border-white/30 hover:bg-white/10",
                    disabled && "pointer-events-none opacity-50",
                  )}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...value,
                        filter_genres: toggleString(value.filter_genres, g.name),
                      })
                    }
                  >
                    {g.name}
                  </button>
                </Badge>
              );
            })}
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="Moments"
          activeCount={value.filter_moments.length + value.filter_excluded_moments.length}
          summary={listSummary([
            ...value.filter_moments,
            ...value.filter_excluded_moments.map((n) => `not ${n}`),
          ])}
        >
          <p className="text-xs leading-relaxed text-white/55">
            Tap once: <span className="text-white">must fit</span> the moment. Tap again:{" "}
            <span className="text-rose-300">⊘ drop tracks marked &ldquo;not for&rdquo;</span> it
            (everything else stays). Tap again to clear.
          </p>
          {MOMENT_GROUPS.map(({ key, label }) => {
            const tags = momentTags.filter((t) => t.subcategory === key);
            return (
              <div key={key} className="flex flex-col gap-2">
                <h4 className="text-xs font-semibold tracking-wide text-white/70 uppercase">
                  {label}
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const on = value.filter_moments.includes(t.name);
                    const not = value.filter_excluded_moments.includes(t.name);
                    return (
                      <Badge
                        key={t.id}
                        asChild
                        variant="outline"
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200 hover:scale-[1.02]",
                          not
                            ? "border-rose-400/70 bg-rose-500/20 text-rose-200 hover:bg-rose-500/25"
                            : on
                              ? "border-transparent bg-white/90 text-black hover:bg-white"
                              : "border-white/20 bg-white/5 text-white/85 hover:border-white/30 hover:bg-white/10",
                          disabled && "pointer-events-none opacity-50",
                        )}
                      >
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            if (!on && !not) {
                              onChange({
                                ...value,
                                filter_moments: [...value.filter_moments, t.name],
                              });
                            } else if (on) {
                              onChange({
                                ...value,
                                filter_moments: value.filter_moments.filter((n) => n !== t.name),
                                filter_excluded_moments: [
                                  ...value.filter_excluded_moments,
                                  t.name,
                                ],
                              });
                            } else {
                              onChange({
                                ...value,
                                filter_excluded_moments: value.filter_excluded_moments.filter(
                                  (n) => n !== t.name,
                                ),
                              });
                            }
                          }}
                        >
                          {not ? <span className="mr-1 font-bold">⊘</span> : null}
                          <span className={cn(not && "line-through decoration-rose-300/70")}>
                            {t.name}
                          </span>
                        </button>
                      </Badge>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CollapsibleSection>
      </div>
    </div>
  );
}
