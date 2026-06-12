import type { Tool } from '@anthropic-ai/sdk/resources/messages';
import fs from 'fs';
import path from 'path';
import { getDb } from '../db/schema';
import { upsertTrack } from '../db/queries';

export const definition: Tool = {
  name: 'scan_library',
  description: `Recursively scan a directory for audio files (mp3, wav, flac, aiff, m4a, ogg) and import or update their metadata into the music library database. Reports how many files were added, updated, and skipped. Use this when the user wants to import music from a folder.`,
  input_schema: {
    type: 'object' as const,
    properties: {
      directory: {
        type: 'string',
        description: 'Absolute path to the directory to scan'
      }
    },
    required: ['directory']
  }
};

const SUPPORTED_EXTENSIONS = new Set(['.mp3', '.wav', '.flac', '.aiff', '.aif', '.m4a', '.ogg', '.opus']);

function collectAudioFiles(dir: string): string[] {
  const results: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAudioFiles(fullPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

export async function handler(input: { directory: string }): Promise<string> {
  const { directory } = input;
  const { parseBlob } = await import('music-metadata');

  if (!fs.existsSync(directory)) {
    return `Error: Directory not found: ${directory}`;
  }

  const stat = fs.statSync(directory);
  if (!stat.isDirectory()) {
    return `Error: Path is not a directory: ${directory}`;
  }

  process.stdout.write(`Scanning ${directory}...\n`);
  const files = collectAudioFiles(directory);

  if (files.length === 0) {
    return `No audio files found in ${directory}`;
  }

  process.stdout.write(`Found ${files.length} audio files. Reading metadata...\n`);

  const db = getDb();
  let added = 0;
  let updated = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i];
    try {
      const fileBuffer = fs.readFileSync(filePath);
      const metadata = await parseBlob(new Blob([fileBuffer]), { skipCovers: true });
      const { common, format } = metadata;

      const existingRow = db.prepare(`SELECT id FROM tracks WHERE file_path = ?`).get(filePath);
      const isNew = !existingRow;

      upsertTrack(db, {
        file_path: filePath,
        title: common.title ?? path.basename(filePath, path.extname(filePath)),
        artist: common.artist ?? null,
        album_artist: common.albumartist ?? null,
        album: common.album ?? null,
        genre: common.genre?.[0] ?? null,
        duration_seconds: format.duration ?? null,
        bpm: common.bpm ?? null,
        key: common.key ?? null,
        year: common.year ?? null,
        track_number: common.track?.no ?? null,
        disk_number: common.disk?.no ?? null,
        comment: common.comment?.[0]?.text ?? null,
        composer: common.composer?.[0] ?? null,
        label: common.label?.[0] ?? null,
        codec: format.codec ?? null,
        bitrate: format.bitrate ? Math.round(format.bitrate / 1000) : null,
        sample_rate: format.sampleRate ?? null,
        channels: format.numberOfChannels ?? null,
        lossless: format.lossless ? 1 : 0
      });

      if (isNew) added++; else updated++;

      if ((i + 1) % 100 === 0) {
        process.stdout.write(`  Progress: ${i + 1}/${files.length} files processed...\n`);
      }
    } catch (err) {
      failed++;
      errors.push(`${path.basename(filePath)}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  let result = `Scan complete for ${directory}:\n`;
  result += `  - ${added} new tracks added\n`;
  result += `  - ${updated} existing tracks updated\n`;
  result += `  - ${failed} files failed to parse\n`;
  result += `  - ${files.length} total files processed`;

  if (errors.length > 0 && errors.length <= 5) {
    result += `\n\nErrors:\n${errors.map(e => `  - ${e}`).join('\n')}`;
  } else if (errors.length > 5) {
    result += `\n\nFirst 5 errors:\n${errors.slice(0, 5).map(e => `  - ${e}`).join('\n')}`;
  }

  return result;
}
