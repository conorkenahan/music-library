import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { getTrackById, getTrackTags, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'get_track_details',
  description: 'Get complete metadata for a specific track by its ID, including all audio properties, tags, and file information.',
  input_schema: {
    type: 'object' as const,
    properties: {
      track_id: {
        type: 'number',
        description: 'The ID of the track'
      }
    },
    required: ['track_id']
  }
};

export async function handler(input: { track_id: number }): Promise<string> {
  const db = getDb();

  try {
    const track = getTrackById(db, input.track_id);
    if (!track) {
      return `Track ID ${input.track_id} not found.`;
    }

    const tags = getTrackTags(db, track.id);

    const lines: string[] = [
      `Track ID: ${track.id}`,
      `Title:    ${track.title ?? 'Unknown'}`,
      `Artist:   ${track.artist ?? 'Unknown'}`,
    ];

    if (track.album_artist && track.album_artist !== track.artist) {
      lines.push(`Album Artist: ${track.album_artist}`);
    }

    lines.push(`Album:    ${track.album ?? 'Unknown'}`);

    if (track.track_number) {
      const disk = track.disk_number ? ` (Disk ${track.disk_number})` : '';
      lines.push(`Track #:  ${track.track_number}${disk}`);
    }

    lines.push(`Year:     ${track.year ?? 'Unknown'}`);
    lines.push(`Genre:    ${track.genre ?? 'Unknown'}`);

    if (track.composer) lines.push(`Composer: ${track.composer}`);
    if (track.label) lines.push(`Label:    ${track.label}`);
    if (track.comment) lines.push(`Comment:  ${track.comment}`);

    lines.push('');
    lines.push('Audio Properties:');
    if (track.duration_seconds) lines.push(`  Duration:    ${formatDuration(track.duration_seconds)}`);
    if (track.bpm) lines.push(`  BPM:         ${Math.round(track.bpm)}`);
    if (track.key) lines.push(`  Key:         ${track.key}`);
    if (track.codec) lines.push(`  Codec:       ${track.codec}`);
    if (track.bitrate) lines.push(`  Bitrate:     ${track.bitrate} kbps`);
    if (track.sample_rate) lines.push(`  Sample Rate: ${track.sample_rate} Hz`);
    if (track.channels) lines.push(`  Channels:    ${track.channels}`);
    lines.push(`  Lossless:    ${track.lossless ? 'Yes' : 'No'}`);

    lines.push('');
    lines.push(`File: ${track.file_path}`);
    lines.push(`Added:    ${track.date_added}`);
    lines.push(`Modified: ${track.date_modified}`);

    if (tags.length > 0) {
      lines.push(`Tags: ${tags.join(', ')}`);
    }

    return lines.join('\n');
  } catch (err) {
    return `Error getting track details: ${err instanceof Error ? err.message : String(err)}`;
  }
}
