-- Playlist filter: maximum score (null = no upper limit).
alter table wam_playlists
  add column if not exists filter_max_score smallint
  check (filter_max_score between 0 and 100);
