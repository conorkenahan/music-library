#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import readline from 'readline';
import Anthropic from '@anthropic-ai/sdk';
import type { MessageParam } from '@anthropic-ai/sdk/resources/messages';
import { runAgent } from './agent';
import { handler as scanHandler } from './tools/scan_library';
import { getDb } from './db/schema';

// Ensure DB is initialized on startup
getDb();

const program = new Command();

program
  .name('music-agent')
  .description('AI-powered music library manager')
  .version('1.0.0');

// -- scan command (no agent, direct tool call) --
program
  .command('scan <directory>')
  .description('Scan a directory for audio files and import metadata into the library')
  .action(async (directory: string) => {
    try {
      const result = await scanHandler({ directory });
      console.log(result);
    } catch (err) {
      console.error('Scan failed:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

// -- chat command (interactive REPL with agent) --
program
  .command('chat')
  .description('Start an interactive chat session with the music library agent')
  .option('--no-history', 'Start fresh without conversation history (history is kept within a session by default)')
  .action(async () => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey || apiKey === 'your_api_key_here') {
      console.error('Error: ANTHROPIC_API_KEY is not set in your .env file.');
      console.error('Edit .env and add your key: ANTHROPIC_API_KEY=sk-ant-...');
      process.exit(1);
    }

    const client = new Anthropic({ apiKey });
    const conversationHistory: MessageParam[] = [];

    console.log('Music Library Agent');
    console.log('Type your request, or "quit" / Ctrl+C to exit.\n');

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const prompt = () => {
      rl.question('You: ', async (input) => {
        const trimmed = input.trim();
        if (!trimmed) {
          prompt();
          return;
        }

        if (trimmed.toLowerCase() === 'quit' || trimmed.toLowerCase() === 'exit') {
          console.log('Goodbye!');
          rl.close();
          return;
        }

        try {
          process.stdout.write('Agent: ');
          const { response, updatedHistory } = await runAgent(client, trimmed, conversationHistory);

          // Update history in place for next turn
          conversationHistory.length = 0;
          conversationHistory.push(...updatedHistory);

          console.log(response);
          console.log();
        } catch (err) {
          if (err instanceof Error && err.message.includes('401')) {
            console.error('\nError: Invalid API key. Check your ANTHROPIC_API_KEY in .env');
          } else {
            console.error('\nError:', err instanceof Error ? err.message : String(err));
          }
        }

        prompt();
      });
    };

    rl.on('close', () => {
      process.exit(0);
    });

    prompt();
  });

// -- ask command (single one-shot query) --
program
  .command('ask <query...>')
  .description('Send a single question to the agent and print the response')
  .action(async (queryParts: string[]) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey || apiKey === 'your_api_key_here') {
      console.error('Error: ANTHROPIC_API_KEY is not set in your .env file.');
      process.exit(1);
    }

    const client = new Anthropic({ apiKey });
    const query = queryParts.join(' ');

    try {
      const { response } = await runAgent(client, query, []);
      console.log(response);
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

program.parse();
