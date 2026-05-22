import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import { getDb } from '../db/schema';
import { getLibraryStats, formatDuration } from '../db/queries';

export const definition: Tool = {
  name: 'get_library_stats',
  description: 'Get summary statistics about the music library: total track count, genre breakdown, number of artists and albums, BPM range, total and average duration, and more.',
  input_schema: {
    type: 'object' as const,
    properties: {}
  }
};

export async function handler(_input: Record<string, never>): Promise<string> {
  const db = getDb();

  try {
    const stats = getLibraryStats(db);

    if (stats.total === 0) {
      return 'The music library is empty. Use scan_library to import tracks.';
    }

    const lines: string[] = [
      `Library Statistics:`,
      `  Total tracks: ${stats.total}`,
      `  Artists: ${stats.artists}`,
      `  Albums: ${stats.albums}`,
    ];

    if (stats.durationStats?.total) {
      lines.push(`  Total duration: ${formatDuration(stats.durationStats.total)}`);
      lines.push(`  Average track length: ${formatDuration(stats.durationStats.avg)}`);
      lines.push(`  Shortest track: ${formatDuration(stats.durationStats.min)}`);
      lines.push(`  Longest track: ${formatDuration(stats.durationStats.max)}`);
    }

    if (stats.bpmStats?.min) {
      lines.push(`  BPM range: ${Math.round(stats.bpmStats.min)}–${Math.round(stats.bpmStats.max)} (avg ${Math.round(stats.bpmStats.avg)})`);
    }

    if (stats.genres.length > 0) {
      lines.push(`\nGenre breakdown:`);
      for (const { genre, count } of stats.genres) {
        const pct = ((count / stats.total) * 100).toFixed(1);
        lines.push(`  ${genre}: ${count} tracks (${pct}%)`);
      }
    }

    return lines.join('\n');
  } catch (err) {
    return `Error getting library stats: ${err instanceof Error ? err.message : String(err)}`;
  }
}
