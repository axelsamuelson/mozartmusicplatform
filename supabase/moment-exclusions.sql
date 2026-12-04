-- "Not for <moment>" tags: rating_moments rows with excluded = true.
alter table rating_moments
  add column if not exists excluded boolean not null default false;

-- Playlist filter: drop tracks marked "not for" any of these moments (names).
alter table wam_playlists
  add column if not exists filter_excluded_moments text[];
