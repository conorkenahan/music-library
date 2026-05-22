import Anthropic from '@anthropic-ai/sdk';
import type {
  MessageParam,
  ToolUseBlock,
  TextBlock,
} from '@anthropic-ai/sdk/resources/messages';
import { toolDefinitions, dispatchTool } from './tools/index';

const SYSTEM_PROMPT = `You are a music library assistant with access to a local SQLite-backed music library. You help the user manage, organize, search, and create playlists from their music collection.

You have these tools available:
- scan_library: Import audio files from a directory into the library
- search_tracks: Query tracks by artist, genre, BPM, duration, key, year, tags, or text
- get_library_stats: Summarize the library (counts, genres, BPM/duration ranges)
- create_playlist: Create a named playlist
- add_to_playlist: Add track IDs to a playlist
- get_playlist: Retrieve a playlist with its tracks
- list_playlists: List all playlists
- tag_tracks: Apply tags to tracks
- get_track_details: Full metadata for a specific track
- delete_playlist: Remove a playlist
- export_playlist: Save a playlist as an M3U file

When handling complex requests, think step by step:
1. Gather information first (search, get stats)
2. Evaluate what you found
3. Make decisions (curate, filter, order)
4. Execute (create playlists, add tracks, tag)
5. Confirm with the user

For playlist generation:
- ALWAYS search first to understand what's available
- Curate thoughtfully — don't just dump every matching track
- Consider track ordering (e.g., build energy gradually, maintain mood coherence)
- Check that the total duration meets any time constraint before finalizing
- Use multiple searches with different filters to find the best tracks

For searches that return many results, use offset to paginate if you need to see more.
Track IDs are stable — use them when adding to playlists or tagging.

Be conversational and helpful. Explain what you're doing, especially for multi-step operations.`;

export async function runAgent(
  client: Anthropic,
  userMessage: string,
  conversationHistory: MessageParam[]
): Promise<{ response: string; updatedHistory: MessageParam[] }> {
  const messages: MessageParam[] = [
    ...conversationHistory,
    { role: 'user', content: userMessage }
  ];

  let iterations = 0;
  const MAX_ITERATIONS = 20;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: toolDefinitions,
      messages,
    });

    // Add assistant's response to history
    messages.push({ role: 'assistant', content: response.content });

    // Check stop reason
    if (response.stop_reason === 'end_turn') {
      // Extract text response
      const textBlock = response.content.find((b): b is TextBlock => b.type === 'text');
      const finalText = textBlock?.text ?? '(No response)';

      // Return updated history (excluding the initial user message which was already in history)
      const updatedHistory = messages;
      return { response: finalText, updatedHistory };
    }

    if (response.stop_reason === 'tool_use') {
      const toolUseBlocks = response.content.filter((b): b is ToolUseBlock => b.type === 'tool_use');

      // Execute all tool calls (they may be parallel)
      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolCall) => {
          process.stderr.write(`  [tool] ${toolCall.name}(${JSON.stringify(toolCall.input)})\n`);
          const result = await dispatchTool(toolCall.name, toolCall.input as Record<string, unknown>);
          return {
            type: 'tool_result' as const,
            tool_use_id: toolCall.id,
            content: result,
          };
        })
      );

      // Send tool results back
      messages.push({ role: 'user', content: toolResults });
      continue;
    }

    // Unexpected stop reason
    break;
  }

  const updatedHistory = messages;
  return {
    response: `Agent reached iteration limit (${MAX_ITERATIONS}). The last response may be incomplete.`,
    updatedHistory
  };
}
