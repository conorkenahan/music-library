import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { getPlaylistById, getPlaylistByName, deletePlaylist } from '../db/queries';

export const definition: Tool = {
  name: 'delete_playlist',
  description: 'Permanently delete a playlist and all its track associations. Does not delete the tracks themselves, only the playlist.',
  input_schema: {
    type: 'object' as const,
    properties: {
      playlist_id: {
        type: 'number',
        description: 'ID of the playlist to delete'
      },
      playlist_name: {
        type: 'string',
        description: 'Name of the playlist to delete (alternative to playlist_id)'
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

    const deleted = deletePlaylist(db, playlist.id);
    if (deleted) {
      return `Playlist "${playlist.name}" (ID: ${playlist.id}) has been deleted.`;
    }
    return `Failed to delete playlist "${playlist.name}".`;
  } catch (err) {
    return `Error deleting playlist: ${err instanceof Error ? err.message : String(err)}`;
  }
}
