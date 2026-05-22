import type { Tool } from '@anthropic-ai/sdk/resources/messages';

import * as scanLibrary from './scan_library';
import * as searchTracks from './search_tracks';
import * as getLibraryStats from './get_library_stats';
import * as createPlaylist from './create_playlist';
import * as addToPlaylist from './add_to_playlist';
import * as getPlaylist from './get_playlist';
import * as listPlaylists from './list_playlists';
import * as tagTracks from './tag_tracks';
import * as getTrackDetails from './get_track_details';
import * as deletePlaylist from './delete_playlist';
import * as exportPlaylist from './export_playlist';

export const toolDefinitions: Tool[] = [
  scanLibrary.definition,
  searchTracks.definition,
  getLibraryStats.definition,
  createPlaylist.definition,
  addToPlaylist.definition,
  getPlaylist.definition,
  listPlaylists.definition,
  tagTracks.definition,
  getTrackDetails.definition,
  deletePlaylist.definition,
  exportPlaylist.definition,
];

type ToolHandler = (input: Record<string, unknown>) => Promise<string>;

const handlers: Record<string, ToolHandler> = {
  scan_library: scanLibrary.handler as ToolHandler,
  search_tracks: searchTracks.handler as ToolHandler,
  get_library_stats: getLibraryStats.handler as ToolHandler,
  create_playlist: createPlaylist.handler as ToolHandler,
  add_to_playlist: addToPlaylist.handler as ToolHandler,
  get_playlist: getPlaylist.handler as ToolHandler,
  list_playlists: listPlaylists.handler as ToolHandler,
  tag_tracks: tagTracks.handler as ToolHandler,
  get_track_details: getTrackDetails.handler as ToolHandler,
  delete_playlist: deletePlaylist.handler as ToolHandler,
  export_playlist: exportPlaylist.handler as ToolHandler,
};

export async function dispatchTool(name: string, input: Record<string, unknown>): Promise<string> {
  const handler = handlers[name];
  if (!handler) {
    return `Error: Unknown tool "${name}"`;
  }
  try {
    return await handler(input);
  } catch (err) {
    return `Tool "${name}" failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}
