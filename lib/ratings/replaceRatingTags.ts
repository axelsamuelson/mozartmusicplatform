import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Replace genre/moment tags for a rating without leaving an empty wipe
 * if the insert fails (restore previous rows on failure).
 */
export async function replaceRatingTags(
  supabase: SupabaseClient,
  ratingId: string,
  genreIds: number[],
  momentIds: number[],
  /** "Not for" moments. Undefined = keep the existing ones (e.g. Live ratings). */
  excludedMomentIds?: number[],
): Promise<{ error: string | null }> {
  const [{ data: prevGenres }, { data: prevMoments }] = await Promise.all([
    supabase
      .from("rating_genres")
      .select("genre_tag_id")
      .eq("rating_id", ratingId),
    supabase
      .from("rating_moments")
      .select("moment_tag_id, excluded")
      .eq("rating_id", ratingId),
  ]);

  const previousGenreRows = (prevGenres ?? []).map((r) => ({
    rating_id: ratingId,
    genre_tag_id: r.genre_tag_id as number,
  }));
  const previousMomentRows = (prevMoments ?? []).map((r) => ({
    rating_id: ratingId,
    moment_tag_id: r.moment_tag_id as number,
    excluded: r.excluded === true,
  }));

  const positive = new Set(momentIds);
  const excluded = (
    excludedMomentIds ??
    previousMomentRows.filter((r) => r.excluded).map((r) => r.moment_tag_id)
  ).filter((id) => !positive.has(id));
  const momentRows = [
    ...[...positive].map((moment_tag_id) => ({
      rating_id: ratingId,
      moment_tag_id,
      excluded: false,
    })),
    ...[...new Set(excluded)].map((moment_tag_id) => ({
      rating_id: ratingId,
      moment_tag_id,
      excluded: true,
    })),
  ];

  const [{ error: delG }, { error: delMom }] = await Promise.all([
    supabase.from("rating_genres").delete().eq("rating_id", ratingId),
    supabase.from("rating_moments").delete().eq("rating_id", ratingId),
  ]);
  if (delG) return { error: delG.message };
  if (delMom) return { error: delMom.message };

  const restorePrevious = async () => {
    if (previousGenreRows.length) {
      await supabase.from("rating_genres").insert(previousGenreRows);
    }
    if (previousMomentRows.length) {
      await supabase.from("rating_moments").insert(previousMomentRows);
    }
  };

  try {
    if (genreIds.length) {
      const { error } = await supabase.from("rating_genres").insert(
        genreIds.map((genre_tag_id) => ({ rating_id: ratingId, genre_tag_id })),
      );
      if (error) {
        await restorePrevious();
        return { error: error.message };
      }
    }
    if (momentRows.length) {
      const { error } = await supabase.from("rating_moments").insert(momentRows);
      if (error) {
        await restorePrevious();
        return { error: error.message };
      }
    }
  } catch (e) {
    await restorePrevious();
    return {
      error: e instanceof Error ? e.message : "Failed to write rating tags",
    };
  }

  return { error: null };
}
