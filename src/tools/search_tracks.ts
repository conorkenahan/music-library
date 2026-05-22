import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { searchTracks, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'search_tracks',
  description: `Search and filter tracks in the music library. Supports combining multiple criteria: free text search (title/artist/album), genre, BPM range, duration range, musical key, year, and tags. Returns up to 30 results by default with total count. Use offset to paginate through more results.`,
  input_schema: {
    type: 'object' as const,
    properties: {
      query: {
        type: 'string',
        description: 'Free text search across title, artist, and album'
      },
      artist: {
        type: 'string',
        description: 'Filter by artist name (partial match)'
      },
      album: {
        type: 'string',
        description: 'Filter by album name (partial match)'
      },
      genre: {
        type: 'string',
        description: 'Filter by genre (partial match, e.g. "jazz", "hip-hop")'
      },
      bpm_min: {
        type: 'number',
        description: 'Minimum BPM (beats per minute)'
      },
      bpm_max: {
        type: 'number',
        description: 'Maximum BPM'
      },
      duration_min: {
        type: 'number',
        description: 'Minimum duration in seconds'
      },
      duration_max: {
        type: 'number',
        description: 'Maximum duration in seconds'
      },
      key: {
        type: 'string',
        description: 'Musical key (e.g. "Am", "C", "F#m")'
      },
      year: {
        type: 'number',
        description: 'Exact release year'
      },
      year_min: {
        type: 'number',
        description: 'Minimum release year'
      },
      year_max: {
        type: 'number',
        description: 'Maximum release year'
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Filter by tags (track must have ALL specified tags)'
      },
      limit: {
        type: 'number',
        description: 'Number of results to return (default 30, max 50)'
      },
      offset: {
        type: 'number',
        description: 'Offset for pagination (default 0)'
      }
    }
  }
};

export async function handler(input: {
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
}): Promise<string> {
  const db = getDb();
  const limit = Math.min(input.limit ?? 30, 50);
  const offset = input.offset ?? 0;

  try {
    const { tracks, total } = searchTracks(db, { ...input, limit, offset });

    if (total === 0) {
      return 'No tracks found matching your criteria.';
    }

    const lines: string[] = [
      `Found ${total} track${total !== 1 ? 's' : ''}${total > limit ? ` (showing ${offset + 1}–${Math.min(offset + limit, total)})` : ''}:`
    ];

    for (const t of tracks) {
      const duration = t.duration_seconds ? ` [${formatDuration(t.duration_seconds)}]` : '';
      const bpm = t.bpm ? ` ${Math.round(t.bpm)}bpm` : '';
      const key = t.key ? ` ${t.key}` : '';
      const genre = t.genre ? ` | ${t.genre}` : '';
      lines.push(
        `  ID:${t.id} "${t.title ?? 'Unknown'}" — ${t.artist ?? 'Unknown Artist'} (${t.album ?? 'Unknown Album'}, ${t.year ?? '?'})${duration}${bpm}${key}${genre}`
      );
    }

    if (total > offset + limit) {
      lines.push(`\n(${total - offset - limit} more results. Use offset=${offset + limit} to see the next page.)`);
    }

    return lines.join('\n');
  } catch (err) {
    return `Error searching tracks: ${err instanceof Error ? err.message : String(err)}`;
  }
}
