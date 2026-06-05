# music-agent

A CLI tool that uses Claude AI to manage a local music library. Import your audio files, then use natural language to search, tag, and build playlists.

## What it does

- **Scans** directories of audio files and imports their metadata (title, artist, BPM, key, genre, year, codec, bitrate, etc.) into a local SQLite database
- **Searches** your library by any combination of criteria — BPM range, musical key, genre, year, tags, or free text
- **Creates playlists** through conversation — describe what you want and the agent finds matching tracks, curates the order, and assembles the playlist
- **Tags tracks** with freeform labels for flexible organization
- **Exports playlists** as M3U files that any media player can open

## Requirements

- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/)

## Setup

```bash
npm install
npm run build
```

Add your API key to `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
MUSIC_DB_PATH=./music-library.db   # optional, defaults to this
```

## Usage

### Import your music

```bash
node dist/index.js scan /path/to/your/music
```

Recursively scans for `.mp3`, `.wav`, `.flac`, `.aiff`, `.m4a`, `.ogg`, `.opus` files and imports their metadata. Re-scanning is safe — existing tracks are updated, not duplicated.

### Chat with the agent

```bash
node dist/index.js chat
```

Starts an interactive session with persistent conversation history. The agent remembers context across turns within a session.

Example prompts:

```
You: What genres do I have?
You: Make me a 1-hour deep house playlist that builds from 120 to 130 BPM
You: Find all tracks in Am or Em under 6 minutes
You: Tag everything by Four Tet as "ambient"
You: Export the playlist "Late Night" to ~/Desktop/late-night.m3u
```

### One-shot query

```bash
node dist/index.js ask how many tracks do I have
node dist/index.js ask "what are my top genres"
```

## How it works

The agent runs a tool-use loop against `claude-sonnet-4-20250514`. When you make a request, Claude decides which tools to call, receives their results, and continues until it has a final answer. For complex requests, this typically looks like:

1. **Gather** — search the library to understand what's available
2. **Evaluate** — filter, curate, and consider ordering (energy flow, mood, duration constraints)
3. **Execute** — create playlists, apply tags, export files
4. **Confirm** — report back what was done

When Claude needs to call multiple tools at once (e.g., several parallel searches), they execute concurrently. The loop caps at 20 iterations.

### Available tools

| Tool | Description |
|------|-------------|
| `scan_library` | Import audio files from a directory |
| `search_tracks` | Filter by BPM, key, genre, year, tags, free text, with pagination |
| `get_library_stats` | Counts, genre breakdown, BPM/duration ranges |
| `create_playlist` | Create a named playlist |
| `add_to_playlist` | Add track IDs to a playlist |
| `get_playlist` | Retrieve a playlist with its tracks |
| `list_playlists` | List all playlists |
| `delete_playlist` | Remove a playlist |
| `tag_tracks` | Apply freeform tags to tracks |
| `get_track_details` | Full metadata for a single track |
| `export_playlist` | Save a playlist as an M3U file |

## Database

All data is stored in a single SQLite file (`music-library.db` by default). Schema:

- **tracks** — audio file metadata: title, artist, album, genre, duration, BPM, key, year, codec, bitrate, sample rate, etc.
- **playlists** — named playlists with optional description
- **playlist_tracks** — ordered many-to-many join between playlists and tracks
- **tags** — freeform tag names (case-insensitive)
- **track_tags** — many-to-many join between tracks and tags

The database is never written to during read-only operations (search, stats). WAL mode is enabled for better concurrent read performance.

## Development

```bash
npm run dev -- scan /path/to/music    # run without building
npm run dev -- chat
npm run build                          # compile to dist/
```

## Stack

TypeScript · Node.js · [`@anthropic-ai/sdk`](https://github.com/anthropic-ai/anthropic-sdk) · [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) · [`music-metadata`](https://github.com/borewit/music-metadata) · [`commander`](https://github.com/tj/commander.js)
