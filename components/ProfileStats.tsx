"use client";

import Link from "next/link";
import { useMemo } from "react";

import {
  currentStreak,
  dailyCounts,
  percent,
  weekOverWeek,
} from "@/lib/profile/ratingStats";
import { glassSurface } from "@/lib/wamUi";
import { cn } from "@/lib/utils";

export type ProfileStatsPayload = {
  rated_tracks: number;
  rated_total: number;
  avg_track_score: number | null;
  rated_at: string[];
  library_unique_tracks: number;
  library_rated_tracks: number;
  library_playlists: number;
  library_synced_at: string | null;
};

const nf = new Intl.NumberFormat("en-US");

function timeAgo(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return null;
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "a month ago" : `${months} months ago`;
}

function StatCard({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(glassSurface, "flex min-h-[9.5rem] flex-col gap-2 p-4 md:p-5", className)}>
      <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
        {label}
      </span>
      {children}
    </div>
  );
}

function Ring({ value }: { value: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-white/10" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        className="stroke-wam transition-[stroke-dashoffset] duration-700"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - v / 100)}
      />
    </svg>
  );
}

export function ProfileStats({ stats }: { stats: ProfileStatsPayload }) {
  const { week, wow, streak } = useMemo(() => {
    const now = new Date();
    return {
      week: dailyCounts(stats.rated_at, 7, now),
      wow: weekOverWeek(stats.rated_at, now),
      streak: currentStreak(stats.rated_at, now),
    };
  }, [stats.rated_at]);

  const coverage = percent(stats.library_rated_tracks, stats.library_unique_tracks);
  const coverageLabel =
    coverage > 0 && coverage < 0.1 ? "<0.1" : coverage.toFixed(coverage < 10 ? 1 : 0);
  const maxDay = Math.max(1, ...week.map((d) => d.count));
  const delta = wow.thisWeek - wow.lastWeek;
  const synced = timeAgo(stats.library_synced_at);

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4" aria-label="Rating stats">
      <StatCard label="Rated tracks">
        <span className="text-4xl font-bold tabular-nums tracking-tight text-white">
          {nf.format(stats.rated_tracks)}
        </span>
        <span className="mt-auto text-xs leading-snug text-white/45">
          {stats.avg_track_score != null ? (
            <>
              Avg score{" "}
              <span className="font-semibold text-white/80">{stats.avg_track_score}</span>
            </>
          ) : null}
          {stats.rated_total > stats.rated_tracks ? (
            <> · {nf.format(stats.rated_total)} incl. albums &amp; artists</>
          ) : null}
        </span>
      </StatCard>

      <StatCard label="Library rated">
        {stats.library_unique_tracks > 0 ? (
          <>
            <div className="flex items-center gap-3">
              <Ring value={coverage} />
              <span className="text-3xl font-bold tabular-nums tracking-tight text-white">
                {coverageLabel}
                <span className="text-lg text-white/50">%</span>
              </span>
            </div>
            <span className="mt-auto text-xs leading-snug text-white/45">
              {nf.format(stats.library_rated_tracks)} of{" "}
              {nf.format(stats.library_unique_tracks)} unique tracks in your{" "}
              {stats.library_playlists} playlists
              {synced ? (
                <>
                  {" "}
                  ·{" "}
                  <Link href="/playlists/spotify" className="text-white/60 underline-offset-2 hover:text-wam hover:underline">
                    synced {synced}
                  </Link>
                </>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span className="text-3xl font-bold text-white/30">–</span>
            <Link
              href="/playlists/spotify"
              className="mt-auto text-xs font-medium text-wam hover:underline"
            >
              Sync your Spotify playlists to see coverage
            </Link>
          </>
        )}
      </StatCard>

      <StatCard label="Last 7 days">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold tabular-nums tracking-tight text-white">
            {wow.thisWeek}
          </span>
          {wow.thisWeek > 0 || wow.lastWeek > 0 ? (
            <span
              className={cn(
                "text-xs font-semibold tabular-nums",
                delta > 0 ? "text-wam" : delta < 0 ? "text-rose-300" : "text-white/40",
              )}
              title={`${wow.lastWeek} the 7 days before`}
            >
              {delta > 0 ? "▲" : delta < 0 ? "▼" : "="} {Math.abs(delta)}
            </span>
          ) : null}
        </div>
        <div className="mt-auto flex items-end gap-1" aria-hidden>
          {week.map((d, i) => (
            <div key={d.key} className="flex flex-1 flex-col items-center justify-end gap-1">
              <div
                className={cn(
                  "w-full rounded-sm",
                  d.count > 0 ? (i === week.length - 1 ? "bg-wam" : "bg-wam/55") : "bg-white/10",
                )}
                style={{ height: `${d.count > 0 ? Math.max(4, Math.round((d.count / maxDay) * 28)) : 3}px` }}
                title={`${d.count} on ${d.date.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}`}
              />
              <span className="text-[9px] leading-none text-white/35">
                {d.date.toLocaleDateString(undefined, { weekday: "narrow" })}
              </span>
            </div>
          ))}
        </div>
      </StatCard>

      <StatCard label="Streak">
        <span className="text-4xl font-bold tabular-nums tracking-tight text-white">
          {streak}
          <span className="ml-1 text-lg font-semibold text-white/50">
            {streak === 1 ? "day" : "days"}
          </span>
        </span>
        <span className="mt-auto text-xs leading-snug text-white/45">
          {streak > 0
            ? "Days in a row with at least one rating"
            : "Rate a track today to start a streak"}
        </span>
      </StatCard>
    </section>
  );
}
