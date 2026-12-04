import { type NextRequest, NextResponse } from "next/server";

import {
  fetchPlaylistTrackStats,
  spotifyGetJson,
} from "@/lib/spotify/userLibraryPlaylists";
import { createClient } from "@/lib/supabase/server";
import { requireProviderAccessToken } from "@/lib/supabase/providerToken";

export const dynamic = "force-dynamic";

type AlbumTracksPage = {
  items?: Array<{ id?: string | null; is_local?: boolean }>;
  next?: string | null;
};

async function fetchAlbumTrackIds(token: string, albumId: string): Promise<string[]> {
  const ids: string[] = [];
  let url: string | null =
    `https://api.spotify.com/v1/albums/${encodeURIComponent(albumId)}/tracks?limit=50&market=from_token`;
  while (url) {
    const page: AlbumTracksPage = await spotifyGetJson<AlbumTracksPage>(token, url);
    for (const t of page.items ?? []) {
      if (t.id && !t.is_local) ids.push(t.id);
    }
    url = page.next ?? null;
  }
  return ids;
}

/**
 * GET ?context=spotify:playlist:…|spotify:album:…
 * Track ids of the playing context (in order) plus the player's shuffle state,
 * so auto-skip can hand Spotify a queue without rated tracks.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const context = request.nextUrl.searchParams.get("context") ?? "";
  const m = context.match(/^spotify:(playlist|album):([A-Za-z0-9]+)$/);
  if (!m) return NextResponse.json({ error: "Unsupported context" }, { status: 400 });
  const kind = m[1]!;
  const id = m[2]!;

  try {
    const token = await requireProviderAccessToken(supabase);
    const [trackIds, player] = await Promise.all([
      kind === "playlist"
        ? fetchPlaylistTrackStats(token, id).then((r) => r.trackRowIds)
        : fetchAlbumTrackIds(token, id),
      fetch("https://api.spotify.com/v1/me/player?market=from_token", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
        .then(async (r) =>
          r.status === 200 ? ((await r.json()) as { shuffle_state?: boolean }) : null,
        )
        .catch(() => null),
    ]);

    return NextResponse.json(
      { trackIds, shuffle: player?.shuffle_state === true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not load context tracks";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
