#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Supadata } from '@supadata/js';
import { buildNote, fileName } from './note.js';
import { summarize } from './summarize.js';
import { getTranscript } from './transcript.js';

try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: fall back to the real environment variables.
}

const link = process.argv[2];
if (!link) {
  console.error('Usage: video-to-notes <video link>');
  process.exit(1);
}

const { SUPADATA_API_KEY, GEMINI_API_KEY, GEMINI_MODEL, SUMMARY_LANGUAGE } = process.env;
if (!SUPADATA_API_KEY) {
  console.error('Missing SUPADATA_API_KEY. Copy .env.example to .env and add your key.');
  process.exit(1);
}

try {
  const client = new Supadata({ apiKey: SUPADATA_API_KEY });
  console.log('Fetching transcript...');
  const { platform, text, lang } = await getTranscript(client, link);

  let summary = '';
  if (GEMINI_API_KEY) {
    console.log('Summarizing...');
    try {
      summary = await summarize(text, {
        apiKey: GEMINI_API_KEY,
        model: GEMINI_MODEL || undefined,
        language: SUMMARY_LANGUAGE || undefined,
      });
    } catch (error) {
      console.warn(`Saving the note without a summary. ${error.message}`);
    }
  }

  await mkdir('notes', { recursive: true });
  const path = join('notes', fileName(platform, link));
  await writeFile(path, buildNote({ link, platform, lang, text, summary }), 'utf8');
  console.log(`Saved ${path} (${text.length} characters of transcript).`);
} catch (error) {
  console.error(error.details ? `${error.message}: ${error.details}` : error.message);
  process.exit(1);
}
