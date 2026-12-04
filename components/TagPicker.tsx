"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pin } from "lucide-react";
import { toast } from "sonner";

import { TempoIntensitySlider } from "@/components/TempoIntensitySlider";
import { Badge } from "@/components/ui/badge";
import {
  getTopSuggestions,
  sortMomentTagsWithSuggestions,
} from "@/lib/ratings/tagSuggestions";
import { sortGenreTagsByPopularity } from "@/lib/ratings/topGenres";
import {
  invalidateTopGenreIdsCache,
  loadTopGenreIdsCached,
  peekTopGenreIds,
} from "@/lib/ratings/topGenresCache";
import { WAM_RATINGS_MUTATED } from "@/lib/wamRatingEvents";
import {
  loadPinnedTags,
  togglePinnedTag,
  usePinnedTags,
  type PinKind,
} from "@/lib/ratings/pinnedTags";
import { useLongPress } from "@/lib/useLongPress";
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

export interface TagPickerProps {
  genreTags: GenreTagRow[];
  momentTags: MomentTagRow[];
  selectedGenreIds: number[];
  selectedMomentIds: number[];
  onGenresChange: (ids: number[]) => void;
  onMomentsChange: (ids: number[]) => void;
  /** "Not for" moments. When provided, moment chips cycle off → on → not → off. */
  excludedMomentIds?: number[];
  onExcludedMomentsChange?: (ids: number[]) => void;
  tempo: number | null;
  intensity: number | null;
  onTempoIntensityChange: (tempo: number | null, intensity: number | null) => void;
  disabled?: boolean;
  className?: string;
  visualVariant?: "default" | "dialog";
  showTempoIntensity?: boolean;
}

function toggleId(ids: number[], id: number): number[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return [...ids, id];
}

function pinToggle(kind: PinKind, id: number, name: string) {
  void togglePinnedTag(kind, id)
    .then((pinned) =>
      toast.success(pinned ? `Pinned “${name}”` : `Unpinned “${name}”`, {
        id: "wam-pin-tag",
        duration: 1_800,
      }),
    )
    .catch(() => toast.error("Could not update pin", { id: "wam-pin-tag" }));
}

/** Chip button: tap toggles selection, long-press (or right-click) pins. */
function PressButton({
  disabled,
  pinned,
  onToggle,
  onLongPress,
  className,
  children,
}: {
  disabled?: boolean;
  pinned: boolean;
  onToggle: () => void;
  onLongPress: () => void;
  className?: string;
  children: ReactNode;
}) {
  const { handlers, wasLongPress } = useLongPress(onLongPress);
  return (
    <button
      type="button"
      disabled={disabled}
      {...handlers}
      onClick={() => {
        if (wasLongPress()) return;
        onToggle();
      }}
      title={pinned ? "Hold to unpin" : "Hold to pin"}
      className={cn(
        "inline-flex touch-manipulation items-center gap-1 select-none [-webkit-touch-callout:none]",
        className,
      )}
    >
      {pinned ? <Pin aria-label="Pinned" className="size-3 shrink-0 fill-current opacity-70" /> : null}
      {children}
    </button>
  );
}

function GenreChip({
  genre,
  selected,
  popular,
  pinned = false,
  isDialog,
  disabled,
  onToggle,
}: {
  genre: GenreTagRow;
  selected: boolean;
  popular: boolean;
  pinned?: boolean;
  isDialog: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <Badge
      asChild
      variant="outline"
      className={cn(
        "cursor-pointer rounded-full font-medium transition-colors",
        isDialog
          ? cn(
              "border px-3 py-1 text-xs",
              selected
                ? popular
                  ? "border-violet-300 bg-violet-400/90 text-black hover:bg-violet-300"
                  : "border-wam bg-wam/10 text-wam hover:bg-wam/15"
                : popular
                  ? "border-violet-400/50 bg-violet-500/20 text-violet-200 hover:border-violet-300/70 hover:text-violet-100"
                  : "border-white/15 text-white/60 hover:border-white/30 hover:text-white",
            )
          : cn(
              "border px-2.5 py-1 text-xs transition-all duration-200 hover:scale-[1.02]",
              selected
                ? popular
                  ? "border-transparent bg-violet-300 text-black hover:bg-violet-200"
                  : "border-transparent bg-white text-black hover:bg-white"
                : popular
                  ? "border-violet-400/45 bg-violet-500/20 text-violet-100 hover:border-violet-300/70 hover:bg-violet-500/30"
                  : "border-white/20 bg-white/5 text-white/90 hover:border-white/30 hover:bg-white/10",
            ),
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <PressButton
        disabled={disabled}
        pinned={pinned}
        onToggle={onToggle}
        onLongPress={() => pinToggle("genre", genre.id, genre.name)}
      >
        {genre.name}
      </PressButton>
    </Badge>
  );
}

function ExpandToggle({
  open,
  onToggle,
  openLabel,
  closedLabel,
  disabled,
}: {
  open: boolean;
  onToggle: () => void;
  openLabel: string;
  closedLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className="self-start text-xs font-medium text-white/50 transition-colors hover:text-white/80 disabled:opacity-50"
    >
      {open ? openLabel : closedLabel}
    </button>
  );
}

export function TagPicker({
  genreTags,
  momentTags,
  selectedGenreIds,
  selectedMomentIds,
  onGenresChange,
  onMomentsChange,
  excludedMomentIds,
  onExcludedMomentsChange,
  tempo,
  intensity,
  onTempoIntensityChange,
  disabled,
  className,
  visualVariant = "default",
  showTempoIntensity = true,
}: TagPickerProps) {
  const isDialog = visualVariant === "dialog";
  const [topGenreIds, setTopGenreIds] = useState<number[]>(
    () => peekTopGenreIds() ?? [],
  );
  const [genresExpanded, setGenresExpanded] = useState(false);
  const pins = usePinnedTags();

  useEffect(() => {
    void loadPinnedTags();
  }, []);
  const [momentsExpanded, setMomentsExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    function loadTopGenres() {
      void loadTopGenreIdsCached().then((ids) => {
        if (!cancelled) setTopGenreIds(ids);
      });
    }

    loadTopGenres();
    function onMutated() {
      invalidateTopGenreIdsCache();
      loadTopGenres();
    }
    window.addEventListener(WAM_RATINGS_MUTATED, onMutated);
    return () => {
      cancelled = true;
      window.removeEventListener(WAM_RATINGS_MUTATED, onMutated);
    };
  }, []);

  const suggestions = useMemo(() => {
    if (tempo == null || intensity == null) return [];
    return getTopSuggestions(tempo, intensity);
  }, [tempo, intensity]);

  const pinnedGenres = useMemo(() => {
    const byId = new Map(genreTags.map((g) => [g.id, g] as const));
    return pins.genre.map((id) => byId.get(id)).filter((g): g is GenreTagRow => !!g);
  }, [genreTags, pins.genre]);

  const { top: popularGenres, rest: otherGenres } = useMemo(() => {
    const pinnedIds = new Set(pins.genre);
    return sortGenreTagsByPopularity(
      genreTags.filter((g) => !pinnedIds.has(g.id)),
      topGenreIds.filter((id) => !pinnedIds.has(id)),
    );
  }, [genreTags, topGenreIds, pins.genre]);

  const pinnedMoments = useMemo(() => {
    const byId = new Map(momentTags.map((t) => [t.id, t] as const));
    return pins.moment.map((id) => byId.get(id)).filter((t): t is MomentTagRow => !!t);
  }, [momentTags, pins.moment]);

  const triState = Boolean(excludedMomentIds && onExcludedMomentsChange);
  const excludedIds = excludedMomentIds ?? [];

  const cycleMoment = (id: number) => {
    const on = selectedMomentIds.includes(id);
    const not = excludedIds.includes(id);
    if (!triState) {
      onMomentsChange(toggleId(selectedMomentIds, id));
      return;
    }
    if (!on && !not) {
      onMomentsChange([...selectedMomentIds, id]);
    } else if (on) {
      onMomentsChange(selectedMomentIds.filter((x) => x !== id));
      onExcludedMomentsChange!([...excludedIds, id]);
    } else {
      onExcludedMomentsChange!(excludedIds.filter((x) => x !== id));
    }
  };

  const momentChip = (t: MomentTagRow, suggested: boolean, pinned: boolean) => {
    const on = selectedMomentIds.includes(t.id);
    const not = excludedIds.includes(t.id);
    return (
      <Badge
        key={t.id}
        asChild
        variant="outline"
        className={cn(
          "cursor-pointer rounded-full font-medium transition-colors",
          isDialog
            ? cn(
                "border px-3 py-1 text-xs",
                not
                  ? "border-rose-400/70 bg-rose-500/15 text-rose-300 hover:bg-rose-500/20"
                  : on
                  ? "border-wam bg-wam/10 text-wam hover:bg-wam/15"
                  : suggested
                    ? "border-wam/40 bg-wam/10 text-wam/70 hover:border-wam/50"
                    : "border-white/15 text-white/60 hover:border-white/30 hover:text-white",
              )
            : cn(
                "border px-2.5 py-1 text-xs transition-all duration-200 hover:scale-[1.02]",
                not
                  ? "border-rose-400/70 bg-rose-500/20 text-rose-200 hover:bg-rose-500/25"
                  : on
                  ? "border-transparent bg-white/90 text-black hover:bg-white"
                  : suggested
                    ? "border-wam/40 bg-wam/10 text-wam/80 hover:border-wam/50"
                    : "border-white/20 bg-white/5 text-white/85 hover:border-white/30 hover:bg-white/10",
              ),
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <PressButton
          disabled={disabled}
          pinned={pinned}
          onToggle={() => cycleMoment(t.id)}
          onLongPress={() => pinToggle("moment", t.id, t.name)}
        >
          {not ? (
            <span aria-label="Not for" className="font-bold">
              ⊘
            </span>
          ) : null}
          <span className={cn(not && "line-through decoration-rose-300/70")}>{t.name}</span>
          {suggested && !on && !not ? (
            <span className="rounded-full border border-wam/40 bg-wam/10 px-1 py-px text-[10px] font-normal uppercase tracking-wide text-wam/70">
              Suggested
            </span>
          ) : null}
        </PressButton>
      </Badge>
    );
  };

  const selectedOtherGenres = useMemo(() => {
    const selected = new Set(selectedGenreIds);
    return otherGenres.filter((g) => selected.has(g.id));
  }, [otherGenres, selectedGenreIds]);

  const visibleOtherGenres = genresExpanded ? otherGenres : selectedOtherGenres;
  const showMoments =
    momentsExpanded || selectedMomentIds.length > 0 || (excludedMomentIds?.length ?? 0) > 0;

  return (
    <div className={cn("flex flex-col", isDialog ? "gap-6" : "gap-5 md:gap-8", className)}>
      {showTempoIntensity ? (
        <TempoIntensitySlider
          tempo={tempo}
          intensity={intensity}
          onChange={onTempoIntensityChange}
          disabled={disabled}
          variant={isDialog ? "dialog" : "default"}
          intensityFirst
        />
      ) : null}

      <section className="flex flex-col gap-1.5 md:gap-2">
        <h3 className={isDialog ? "text-sm text-white/60" : sectionHeading}>Genre</h3>
        {!isDialog ? (
          <p className="hidden text-xs leading-relaxed text-white/55 md:block">
            Pick any genres that fit (optional).
          </p>
        ) : null}
        <div className="flex flex-col gap-2.5 md:gap-3">
          {pinnedGenres.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p
                className={cn(
                  "font-medium uppercase tracking-wide text-violet-300/80",
                  isDialog ? "text-[10px]" : "text-[11px]",
                )}
              >
                Pinned
              </p>
              <div className={cn("flex flex-wrap", isDialog ? "gap-2" : "gap-1.5")}>
                {pinnedGenres.map((g) => (
                  <GenreChip
                    key={g.id}
                    genre={g}
                    popular
                    pinned
                    selected={selectedGenreIds.includes(g.id)}
                    isDialog={isDialog}
                    disabled={disabled}
                    onToggle={() => onGenresChange(toggleId(selectedGenreIds, g.id))}
                  />
                ))}
              </div>
            </div>
          ) : null}
          {popularGenres.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <p
                className={cn(
                  "font-medium uppercase tracking-wide text-violet-300/80",
                  isDialog ? "text-[10px]" : "text-[11px]",
                )}
              >
                Most used
              </p>
              <div className={cn("flex flex-wrap", isDialog ? "gap-2" : "gap-1.5")}>
                {popularGenres.map((g) => (
                  <GenreChip
                    key={g.id}
                    genre={g}
                    popular
                    selected={selectedGenreIds.includes(g.id)}
                    isDialog={isDialog}
                    disabled={disabled}
                    onToggle={() =>
                      onGenresChange(toggleId(selectedGenreIds, g.id))
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}

          {visibleOtherGenres.length > 0 ? (
            <div className={cn("flex flex-wrap", isDialog ? "gap-2" : "gap-1.5")}>
              {visibleOtherGenres.map((g) => (
                <GenreChip
                  key={g.id}
                  genre={g}
                  popular={false}
                  selected={selectedGenreIds.includes(g.id)}
                  isDialog={isDialog}
                  disabled={disabled}
                  onToggle={() =>
                    onGenresChange(toggleId(selectedGenreIds, g.id))
                  }
                />
              ))}
            </div>
          ) : null}

          {!isDialog && pinnedGenres.length === 0 ? (
            <p className="hidden text-[11px] text-white/35 md:block">
              Tip: hold a tag (or right-click) to pin it here.
            </p>
          ) : null}

          {otherGenres.length > 0 ? (
            <ExpandToggle
              open={genresExpanded}
              onToggle={() => setGenresExpanded((v) => !v)}
              closedLabel={`+ More genres (${otherGenres.length})`}
              openLabel="Show fewer genres"
              disabled={disabled}
            />
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-3 md:gap-4">
        {pinnedMoments.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p
              className={cn(
                "font-medium uppercase tracking-wide text-wam/70",
                isDialog ? "text-[10px]" : "text-[11px]",
              )}
            >
              Pinned moments
            </p>
            <div className={cn("flex flex-wrap", isDialog ? "gap-2" : "gap-1.5")}>
              {pinnedMoments.map((t) => momentChip(t, false, true))}
            </div>
          </div>
        ) : null}
        {!showMoments ? (
          <ExpandToggle
            open={false}
            onToggle={() => setMomentsExpanded(true)}
            closedLabel="+ Add moment"
            openLabel="Hide moment"
            disabled={disabled}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <h3 className={isDialog ? "text-sm text-white/60" : sectionHeading}>
                Moment
              </h3>
              {selectedMomentIds.length === 0 && (excludedMomentIds?.length ?? 0) === 0 ? (
                <ExpandToggle
                  open
                  onToggle={() => setMomentsExpanded(false)}
                  closedLabel="+ Add moment"
                  openLabel="Hide"
                  disabled={disabled}
                />
              ) : null}
            </div>
            {triState ? (
              <p className="text-[11px] leading-relaxed text-white/45">
                Tap: <span className="text-wam">fits</span> → tap again:{" "}
                <span className="text-rose-300">⊘ not for</span> → tap again: clear
              </p>
            ) : !isDialog ? (
              <p className="hidden text-xs leading-relaxed text-white/55 md:block">
                Place, occasion, and activity — pick any that apply (optional).
              </p>
            ) : null}
            {MOMENT_GROUPS.map(({ key, label }) => {
              const pinnedIds = new Set(pins.moment);
              const tags = momentTags.filter(
                (t) => t.subcategory === key && !pinnedIds.has(t.id),
              );
              const sorted = sortMomentTagsWithSuggestions(tags, suggestions);
              if (sorted.length === 0) return null;
              return (
                <div key={key} className="flex flex-col gap-2">
                  <h4
                    className={cn(
                      "font-medium uppercase",
                      isDialog
                        ? "text-xs tracking-wider text-white/40"
                        : "text-xs font-semibold tracking-wide text-white/70",
                    )}
                  >
                    {label}
                  </h4>
                  <div className={cn("flex flex-wrap", isDialog ? "gap-2" : "gap-1.5")}>
                    {sorted.map(({ tag: t, suggested }) => momentChip(t, suggested, false))}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </section>
    </div>
  );
}
