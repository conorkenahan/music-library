import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { listPlaylists, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'list_playlists',
  description: 'List all playlists in the library with their track count and total duration.',
  input_schema: {
    type: 'object' as const,
    properties: {}
  }
};

export async function handler(_input: Record<string, never>): Promise<string> {
  const db = getDb();

  try {
    const playlists = listPlaylists(db);

    if (playlists.length === 0) {
      return 'No playlists found. Use create_playlist to create one.';
    }

    const lines = [`${playlists.length} playlist${playlists.length !== 1 ? 's' : ''}:`];
    for (const p of playlists) {
      const duration = p.total_duration ? ` | ${formatDuration(p.total_duration)}` : '';
      lines.push(`  ID:${p.id} "${p.name}" — ${p.track_count} tracks${duration}`);
      if (p.description) lines.push(`         ${p.description}`);
    }

    return lines.join('\n');
  } catch (err) {
    return `Error listing playlists: ${err instanceof Error ? err.message : String(err)}`;
  }
}
