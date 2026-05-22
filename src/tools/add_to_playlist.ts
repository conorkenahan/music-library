import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { getPlaylistById, getPlaylistByName, addTracksToPlaylist, getTrackById } from '../db/queries';

export const definition: Tool = {
  name: 'add_to_playlist',
  description: 'Add tracks to a playlist by their track IDs. Tracks are appended in order. Specify playlist by ID or name.',
  input_schema: {
    type: 'object' as const,
    properties: {
      playlist_id: {
        type: 'number',
        description: 'ID of the playlist to add tracks to'
      },
      playlist_name: {
        type: 'string',
        description: 'Name of the playlist (alternative to playlist_id)'
      },
      track_ids: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of track IDs to add to the playlist, in order'
      }
    },
    required: ['track_ids']
  }
};

export async function handler(input: {
  playlist_id?: number;
  playlist_name?: string;
  track_ids: number[];
}): Promise<string> {
  const db = getDb();

  try {
    let playlist = null;
    if (input.playlist_id !== undefined) {
      playlist = getPlaylistById(db, input.playlist_id);
    } else if (input.playlist_name) {
      playlist = getPlaylistByName(db, input.playlist_name);
    }

    if (!playlist) {
      return `Error: Playlist not found. Provide a valid playlist_id or playlist_name.`;
    }

    // Validate track IDs
    const validIds: number[] = [];
    const invalidIds: number[] = [];
    for (const id of input.track_ids) {
      if (getTrackById(db, id)) {
        validIds.push(id);
      } else {
        invalidIds.push(id);
      }
    }

    if (validIds.length === 0) {
      return `Error: None of the provided track IDs exist in the library.`;
    }

    addTracksToPlaylist(db, playlist.id, validIds);

    let result = `Added ${validIds.length} track${validIds.length !== 1 ? 's' : ''} to playlist "${playlist.name}"`;
    if (invalidIds.length > 0) {
      result += `\nWarning: ${invalidIds.length} track IDs not found and skipped: ${invalidIds.join(', ')}`;
    }

    return result;
  } catch (err) {
    return `Error adding tracks to playlist: ${err instanceof Error ? err.message : String(err)}`;
  }
}
