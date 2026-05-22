import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import fs from 'fs';
import path from 'path';
import { getDb } from '../db/schema';
import { getPlaylistById, getPlaylistByName, getPlaylistTracks, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'export_playlist',
  description: 'Export a playlist as an M3U file that media players can open. The M3U file contains absolute paths to the actual audio files. Specify output path or defaults to the playlist name in the current directory.',
  input_schema: {
    type: 'object' as const,
    properties: {
      playlist_id: {
        type: 'number',
        description: 'ID of the playlist to export'
      },
      playlist_name: {
        type: 'string',
        description: 'Name of the playlist to export (alternative to playlist_id)'
      },
      output_path: {
        type: 'string',
        description: 'Full path where the M3U file should be saved (e.g. /Users/conor/Desktop/my-playlist.m3u). Defaults to <playlist-name>.m3u in the current directory.'
      }
    }
  }
};

export async function handler(input: {
  playlist_id?: number;
  playlist_name?: string;
  output_path?: string;
}): Promise<string> {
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
    if (tracks.length === 0) {
      return `Playlist "${playlist.name}" is empty — nothing to export.`;
    }

    const safeName = playlist.name.replace(/[^a-zA-Z0-9_\- ]/g, '_');
    const outputPath = input.output_path ?? path.resolve(`./${safeName}.m3u`);

    const lines: string[] = ['#EXTM3U', ''];

    for (const track of tracks) {
      const duration = track.duration_seconds ? Math.round(track.duration_seconds) : -1;
      const artist = track.artist ?? 'Unknown Artist';
      const title = track.title ?? path.basename(track.file_path);
      lines.push(`#EXTINF:${duration},${artist} - ${title}`);
      lines.push(track.file_path);
      lines.push('');
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');

    const totalDuration = tracks.reduce((sum, t) => sum + (t.duration_seconds ?? 0), 0);
    return [
      `Exported "${playlist.name}" to: ${outputPath}`,
      `  ${tracks.length} tracks | ${formatDuration(totalDuration)}`,
    ].join('\n');
  } catch (err) {
    return `Error exporting playlist: ${err instanceof Error ? err.message : String(err)}`;
  }
}
