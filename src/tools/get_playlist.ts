import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { getPlaylistById, getPlaylistByName, getPlaylistTracks, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'get_playlist',
  description: 'Retrieve a playlist and all its tracks with metadata. Specify by playlist ID or name.',
  input_schema: {
    type: 'object' as const,
    properties: {
      playlist_id: {
        type: 'number',
        description: 'ID of the playlist'
      },
      playlist_name: {
        type: 'string',
        description: 'Name of the playlist (alternative to playlist_id)'
      }
    }
  }
};

export async function handler(input: { playlist_id?: number; playlist_name?: string }): Promise<string> {
  const db = getDb();

  try {
    let playlist = null;
    if (input.playlist_id !== undefined) {
      playlist = getPlaylistById(db, input.playlist_id);
    } else if (input.playlist_name) {
      playlist = getPlaylistByName(db, input.playlist_name);
    } else {
      return `Error: Provide either playlist_id or playlist_name.`;
    }

    if (!playlist) {
      return `Playlist not found.`;
    }

    const tracks = getPlaylistTracks(db, playlist.id);
    const totalDuration = tracks.reduce((sum, t) => sum + (t.duration_seconds ?? 0), 0);

    const lines: string[] = [
      `Playlist: "${playlist.name}" (ID: ${playlist.id})`,
    ];
    if (playlist.description) lines.push(`Description: ${playlist.description}`);
    lines.push(`Created: ${playlist.created_at}`);
    lines.push(`Tracks: ${tracks.length} | Total duration: ${formatDuration(totalDuration)}`);
    lines.push('');

    if (tracks.length === 0) {
      lines.push('(No tracks in this playlist)');
    } else {
      for (const t of tracks) {
        const duration = t.duration_seconds ? ` [${formatDuration(t.duration_seconds)}]` : '';
        const bpm = t.bpm ? ` ${Math.round(t.bpm)}bpm` : '';
        const key = t.key ? ` ${t.key}` : '';
        lines.push(
          `  ${t.position}. ID:${t.id} "${t.title ?? 'Unknown'}" — ${t.artist ?? 'Unknown Artist'}${duration}${bpm}${key}`
        );
      }
    }

    return lines.join('\n');
  } catch (err) {
    return `Error getting playlist: ${err instanceof Error ? err.message : String(err)}`;
  }
}
