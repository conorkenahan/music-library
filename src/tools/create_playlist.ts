import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { createPlaylist, getPlaylistByName } from '../db/queries';

export const definition: Tool = {
  name: 'create_playlist',
  description: 'Create a new playlist with a name and optional description. Returns the playlist ID.',
  input_schema: {
    type: 'object' as const,
    properties: {
      name: {
        type: 'string',
        description: 'Name of the playlist (must be unique)'
      },
      description: {
        type: 'string',
        description: 'Optional description of the playlist'
      }
    },
    required: ['name']
  }
};

export async function handler(input: { name: string; description?: string }): Promise<string> {
  const db = getDb();

  try {
    const existing = getPlaylistByName(db, input.name);
    if (existing) {
      return `Playlist "${input.name}" already exists (ID: ${existing.id}). Use a different name or add tracks to the existing playlist.`;
    }

    const id = createPlaylist(db, input.name, input.description);
    return `Playlist "${input.name}" created with ID: ${id}${input.description ? `\nDescription: ${input.description}` : ''}`;
  } catch (err) {
    return `Error creating playlist: ${err instanceof Error ? err.message : String(err)}`;
  }
}
