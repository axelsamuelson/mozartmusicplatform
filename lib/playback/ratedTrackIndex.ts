import type { SupabaseClient } from "@supabase/supabase-js";

import { ratedTrackFactsFromRow, type RatedTrackIndex } from "@/lib/playback/autoSkipRated";

const PAGE = 1000;

/** Per-track rating facts (tempo / intensity / genre) for every rating the user has. */
export async function loadRatedTrackIndex(
  supabase: SupabaseClient,
  userId: string,
): Promise<RatedTrackIndex> {
  const index: RatedTrackIndex = {};
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("ratings")
      .select(
        "spotify_id, score, tempo, intensity, rating_genres ( genre_tag_id ), rating_moments ( moment_tag_id, excluded )",
      )
      .eq("user_id", userId)
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    for (const r of rows) {
      const sid = r.spotify_id as string;
      if (sid) index[sid] = ratedTrackFactsFromRow(r as Record<string, unknown>);
    }
    if (rows.length < PAGE) break;
  }
  return index;
}
