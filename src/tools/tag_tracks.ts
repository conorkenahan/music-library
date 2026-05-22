import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { applyTags, getTrackById } from '../db/queries';

export const definition: Tool = {
  name: 'tag_tracks',
  description: 'Apply one or more tags to a set of tracks. Tags are created automatically if they don\'t exist. Tags are useful for organizing tracks beyond genre, e.g., "chill", "workout", "deep cuts", "vocals".',
  input_schema: {
    type: 'object' as const,
    properties: {
      track_ids: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of track IDs to tag'
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Array of tag names to apply'
      }
    },
    required: ['track_ids', 'tags']
  }
};

export async function handler(input: { track_ids: number[]; tags: string[] }): Promise<string> {
  const db = getDb();

  try {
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
      return `Error: No valid track IDs provided.`;
    }

    if (input.tags.length === 0) {
      return `Error: No tags provided.`;
    }

    applyTags(db, validIds, input.tags);

    const tagList = input.tags.map(t => `"${t}"`).join(', ');
    let result = `Applied tag${input.tags.length !== 1 ? 's' : ''} ${tagList} to ${validIds.length} track${validIds.length !== 1 ? 's' : ''}`;
    if (invalidIds.length > 0) {
      result += `\nWarning: ${invalidIds.length} track IDs not found and skipped: ${invalidIds.join(', ')}`;
    }

    return result;
  } catch (err) {
    return `Error tagging tracks: ${err instanceof Error ? err.message : String(err)}`;
  }
}
