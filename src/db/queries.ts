import Database from 'better-sqlite3';

export interface Track {
  id: number;
  file_path: string;
  title: string | null;
  artist: string | null;
  album_artist: string | null;
  album: string | null;
  genre: string | null;
  duration_seconds: number | null;
  bpm: number | null;
  key: string | null;
  year: number | null;
  track_number: number | null;
  disk_number: number | null;
  comment: string | null;
  composer: string | null;
  label: string | null;
  codec: string | null;
  bitrate: number | null;
  sample_rate: number | null;
  channels: number | null;
  lossless: number;
  date_added: string;
  date_modified: string;
}

export interface Playlist {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

export interface PlaylistTrack extends Track {
  position: number;
}

export interface SearchFilters {
  query?: string;
  artist?: string;
  album?: string;
  genre?: string;
  bpm_min?: number;
  bpm_max?: number;
  duration_min?: number;
  duration_max?: number;
  key?: string;
  year?: number;
  year_min?: number;
  year_max?: number;
  tags?: string[];
  limit?: number;
  offset?: number;
}

export function upsertTrack(
  db: Database.Database,
  track: Omit<Track, 'id' | 'date_added' | 'date_modified'>
): number {
  const stmt = db.prepare(`
    INSERT INTO tracks (
      file_path, title, artist, album_artist, album, genre,
      duration_seconds, bpm, key, year, track_number, disk_number,
      comment, composer, label, codec, bitrate, sample_rate, channels, lossless,
      date_modified
    ) VALUES (
      @file_path, @title, @artist, @album_artist, @album, @genre,
      @duration_seconds, @bpm, @key, @year, @track_number, @disk_number,
      @comment, @composer, @label, @codec, @bitrate, @sample_rate, @channels, @lossless,
      datetime('now')
    )
    ON CONFLICT(file_path) DO UPDATE SET
      title = excluded.title,
      artist = excluded.artist,
      album_artist = excluded.album_artist,
      album = excluded.album,
      genre = excluded.genre,
      duration_seconds = excluded.duration_seconds,
      bpm = excluded.bpm,
      key = excluded.key,
      year = excluded.year,
      track_number = excluded.track_number,
      disk_number = excluded.disk_number,
      comment = excluded.comment,
      composer = excluded.composer,
      label = excluded.label,
      codec = excluded.codec,
      bitrate = excluded.bitrate,
      sample_rate = excluded.sample_rate,
      channels = excluded.channels,
      lossless = excluded.lossless,
      date_modified = datetime('now')
  `);

  const result = stmt.run(track);
  return result.lastInsertRowid as number;
}

export function searchTracks(db: Database.Database, filters: SearchFilters): { tracks: Track[]; total: number } {
  const conditions: string[] = [];
  const params: Record<string, unknown> = {};
  const limit = filters.limit ?? 30;
  const offset = filters.offset ?? 0;

  if (filters.query) {
    conditions.push(`(t.title LIKE @query OR t.album LIKE @query OR t.artist LIKE @query)`);
    params.query = `%${filters.query}%`;
  }
  if (filters.artist) {
    conditions.push(`t.artist LIKE @artist`);
    params.artist = `%${filters.artist}%`;
  }
  if (filters.album) {
    conditions.push(`t.album LIKE @album`);
    params.album = `%${filters.album}%`;
  }
  if (filters.genre) {
    conditions.push(`t.genre LIKE @genre`);
    params.genre = `%${filters.genre}%`;
  }
  if (filters.bpm_min !== undefined) {
    conditions.push(`t.bpm >= @bpm_min`);
    params.bpm_min = filters.bpm_min;
  }
  if (filters.bpm_max !== undefined) {
    conditions.push(`t.bpm <= @bpm_max`);
    params.bpm_max = filters.bpm_max;
  }
  if (filters.duration_min !== undefined) {
    conditions.push(`t.duration_seconds >= @duration_min`);
    params.duration_min = filters.duration_min;
  }
  if (filters.duration_max !== undefined) {
    conditions.push(`t.duration_seconds <= @duration_max`);
    params.duration_max = filters.duration_max;
  }
  if (filters.key) {
    conditions.push(`t.key = @key`);
    params.key = filters.key;
  }
  if (filters.year !== undefined) {
    conditions.push(`t.year = @year`);
    params.year = filters.year;
  }
  if (filters.year_min !== undefined) {
    conditions.push(`t.year >= @year_min`);
    params.year_min = filters.year_min;
  }
  if (filters.year_max !== undefined) {
    conditions.push(`t.year <= @year_max`);
    params.year_max = filters.year_max;
  }

  let joinClause = '';
  if (filters.tags && filters.tags.length > 0) {
    joinClause = `
      JOIN track_tags tt ON t.id = tt.track_id
      JOIN tags tg ON tt.tag_id = tg.id
    `;
    const tagPlaceholders = filters.tags.map((_, i) => `@tag${i}`).join(', ');
    conditions.push(`tg.name IN (${tagPlaceholders})`);
    filters.tags.forEach((tag, i) => { params[`tag${i}`] = tag; });
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const groupBy = filters.tags && filters.tags.length > 0
    ? `GROUP BY t.id HAVING COUNT(DISTINCT tg.name) = ${filters.tags.length}`
    : '';

  const countSql = `SELECT COUNT(DISTINCT t.id) as total FROM tracks t ${joinClause} ${where} ${groupBy}`;
  const totalRow = db.prepare(countSql).get(params) as { total: number };
  const total = totalRow?.total ?? 0;

  const dataSql = `
    SELECT DISTINCT t.* FROM tracks t
    ${joinClause}
    ${where}
    ${groupBy}
    ORDER BY t.artist, t.album, t.track_number
    LIMIT @limit OFFSET @offset
  `;

  const tracks = db.prepare(dataSql).all({ ...params, limit, offset }) as Track[];
  return { tracks, total };
}

export function getTrackById(db: Database.Database, id: number): Track | null {
  return (db.prepare(`SELECT * FROM tracks WHERE id = ?`).get(id) as Track) ?? null;
}

export function getTrackTags(db: Database.Database, trackId: number): string[] {
  const rows = db.prepare(`
    SELECT tg.name FROM tags tg
    JOIN track_tags tt ON tg.id = tt.tag_id
    WHERE tt.track_id = ?
  `).all(trackId) as { name: string }[];
  return rows.map(r => r.name);
}

export function getLibraryStats(db: Database.Database) {
  const total = (db.prepare(`SELECT COUNT(*) as count FROM tracks`).get() as { count: number }).count;
  const genres = db.prepare(`
    SELECT genre, COUNT(*) as count FROM tracks
    WHERE genre IS NOT NULL AND genre != ''
    GROUP BY genre ORDER BY count DESC
  `).all() as { genre: string; count: number }[];
  const artists = (db.prepare(`SELECT COUNT(DISTINCT artist) as count FROM tracks WHERE artist IS NOT NULL`).get() as { count: number }).count;
  const albums = (db.prepare(`SELECT COUNT(DISTINCT album) as count FROM tracks WHERE album IS NOT NULL`).get() as { count: number }).count;
  const bpmStats = db.prepare(`
    SELECT MIN(bpm) as min, MAX(bpm) as max, AVG(bpm) as avg
    FROM tracks WHERE bpm IS NOT NULL AND bpm > 0
  `).get() as { min: number; max: number; avg: number };
  const durationStats = db.prepare(`
    SELECT MIN(duration_seconds) as min, MAX(duration_seconds) as max,
           SUM(duration_seconds) as total, AVG(duration_seconds) as avg
    FROM tracks WHERE duration_seconds IS NOT NULL
  `).get() as { min: number; max: number; total: number; avg: number };

  return { total, genres, artists, albums, bpmStats, durationStats };
}

export function createPlaylist(db: Database.Database, name: string, description?: string): number {
  const stmt = db.prepare(`INSERT INTO playlists (name, description) VALUES (@name, @description)`);
  const result = stmt.run({ name, description: description ?? null });
  return result.lastInsertRowid as number;
}

export function getPlaylistByName(db: Database.Database, name: string): Playlist | null {
  return (db.prepare(`SELECT * FROM playlists WHERE name = ?`).get(name) as Playlist) ?? null;
}

export function getPlaylistById(db: Database.Database, id: number): Playlist | null {
  return (db.prepare(`SELECT * FROM playlists WHERE id = ?`).get(id) as Playlist) ?? null;
}

export function listPlaylists(db: Database.Database): (Playlist & { track_count: number; total_duration: number })[] {
  return db.prepare(`
    SELECT p.*, COUNT(pt.track_id) as track_count,
           COALESCE(SUM(t.duration_seconds), 0) as total_duration
    FROM playlists p
    LEFT JOIN playlist_tracks pt ON p.id = pt.playlist_id
    LEFT JOIN tracks t ON pt.track_id = t.id
    GROUP BY p.id
    ORDER BY p.name
  `).all() as (Playlist & { track_count: number; total_duration: number })[];
}

export function addTracksToPlaylist(db: Database.Database, playlistId: number, trackIds: number[]): void {
  const maxPos = (db.prepare(`
    SELECT COALESCE(MAX(position), 0) as max_pos FROM playlist_tracks WHERE playlist_id = ?
  `).get(playlistId) as { max_pos: number }).max_pos;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position)
    VALUES (@playlist_id, @track_id, @position)
  `);

  const insertMany = db.transaction((ids: number[]) => {
    ids.forEach((trackId, i) => {
      insert.run({ playlist_id: playlistId, track_id: trackId, position: maxPos + i + 1 });
    });
  });

  insertMany(trackIds);
}

export function getPlaylistTracks(db: Database.Database, playlistId: number): PlaylistTrack[] {
  return db.prepare(`
    SELECT t.*, pt.position FROM tracks t
    JOIN playlist_tracks pt ON t.id = pt.track_id
    WHERE pt.playlist_id = ?
    ORDER BY pt.position
  `).all(playlistId) as PlaylistTrack[];
}

export function deletePlaylist(db: Database.Database, playlistId: number): boolean {
  const result = db.prepare(`DELETE FROM playlists WHERE id = ?`).run(playlistId);
  return result.changes > 0;
}

export function applyTags(db: Database.Database, trackIds: number[], tagNames: string[]): void {
  const getOrCreateTag = db.prepare(`INSERT OR IGNORE INTO tags (name) VALUES (?)`);
  const getTagId = db.prepare(`SELECT id FROM tags WHERE name = ? COLLATE NOCASE`);
  const insertTrackTag = db.prepare(`INSERT OR IGNORE INTO track_tags (track_id, tag_id) VALUES (?, ?)`);

  const apply = db.transaction(() => {
    for (const tagName of tagNames) {
      getOrCreateTag.run(tagName);
      const tag = getTagId.get(tagName) as { id: number };
      for (const trackId of trackIds) {
        insertTrackTag.run(trackId, tag.id);
      }
    }
  });

  apply();
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}
