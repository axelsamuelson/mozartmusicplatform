import { NextResponse } from "next/server";

import {
  buildActivityByMonth,
  buildGenreCounts,
  buildMoodLevelBars,
  buildTopTracksAlbumsArtists,
} from "@/lib/profile/aggregateRatings";
import { loadAllUserRatingsSlim } from "@/lib/ratings/normalize";
import { createClient } from "@/lib/supabase/server";
import type { MoodTagRow } from "@/lib/types/ratings";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [moodsRes, ratings, libraryRes, wamRes] = await Promise.all([
    supabase.from("mood_tags").select("id, level, name, description, color").order("level"),
    loadAllUserRatingsSlim(supabase, user.id),
    supabase
      .from("playlist_tracks")
      .select("playlist_id, track_ids, last_synced_at")
      .eq("user_id", user.id),
    supabase.from("wam_playlists").select("spotify_playlist_id").eq("user_id", user.id),
  ]);

  if (moodsRes.error) {
    return NextResponse.json({ error: moodsRes.error.message }, { status: 500 });
  }

  const mood_tags = (moodsRes.data ?? []) as MoodTagRow[];

  // Library coverage: unique tracks across the user's own playlists (synced on
  // the Library page), excluding WAM playlists since those are built from ratings.
  const wamIds = new Set(
    (wamRes.data ?? []).map((r) => r.spotify_playlist_id as string).filter(Boolean),
  );
  const libraryTrackIds = new Set<string>();
  let librarySyncedAt: string | null = null;
  let libraryPlaylists = 0;
  for (const row of libraryRes.data ?? []) {
    if (wamIds.has(row.playlist_id as string)) continue;
    libraryPlaylists += 1;
    for (const id of (row.track_ids as string[] | null) ?? []) libraryTrackIds.add(id);
    const at = row.last_synced_at as string | null;
    if (at && (!librarySyncedAt || at > librarySyncedAt)) librarySyncedAt = at;
  }
  const trackRatings = ratings.filter((r) => r.item?.type === "track");
  const ratedInLibrary = trackRatings.filter((r) => libraryTrackIds.has(r.spotify_id)).length;
  const scores = trackRatings.map((r) => r.score);

  return NextResponse.json({
    mood_tags,
    ...buildTopTracksAlbumsArtists(ratings),
    activity_by_month: buildActivityByMonth(ratings),
    genre_counts: buildGenreCounts(ratings),
    mood_by_level: buildMoodLevelBars(ratings, mood_tags),
    stats: {
      rated_tracks: trackRatings.length,
      rated_total: ratings.length,
      avg_track_score: scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null,
      rated_at: ratings.map((r) => r.created_at),
      library_unique_tracks: libraryTrackIds.size,
      library_rated_tracks: ratedInLibrary,
      library_playlists: libraryPlaylists,
      library_synced_at: librarySyncedAt,
    },
  });
}
