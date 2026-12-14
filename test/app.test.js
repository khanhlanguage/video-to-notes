import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNote, fileName, toParagraphs } from '../src/note.js';
import { summarize } from '../src/summarize.js';
import { detectPlatform, getTranscript } from '../src/transcript.js';

const noSleep = async () => {};
const fakeClient = (first, jobs = []) => {
  const calls = [];
  const transcript = async (params) => {
    calls.push(params);
    return first;
  };
  transcript.getJobStatus = async () => jobs.shift();
  return { transcript, calls };
};

test('detects supported platforms only', () => {
  assert.equal(detectPlatform('https://youtu.be/dQw4w9WgXcQ'), 'youtube');
  assert.equal(detectPlatform('https://www.tiktok.com/@a/video/1'), 'tiktok');
  assert.equal(detectPlatform('https://fb.watch/abc/'), 'facebook');
  assert.equal(detectPlatform('https://notyoutube.com/watch?v=1'), null);
  assert.equal(detectPlatform('not a link'), null);
});

test('uses native captions for YouTube and auto for others', async () => {
  const yt = fakeClient({ content: 'Hello  world', lang: 'en' });
  assert.deepEqual(await getTranscript(yt, 'https://youtu.be/dQw4w9WgXcQ'), {
    platform: 'youtube',
    text: 'Hello world',
    lang: 'en',
  });
  assert.equal(yt.calls[0].mode, 'native');

  const tt = fakeClient({ content: [{ text: 'a' }, { text: 'b' }], lang: 'vi' });
  assert.equal((await getTranscript(tt, 'https://www.tiktok.com/@a/video/1')).text, 'a b');
  assert.equal(tt.calls[0].mode, 'auto');
});

test('polls a job until it completes, in either response shape', async () => {
  for (const done of [{ status: 'completed', result: { content: 'ok' } }, { status: 'completed', content: 'ok' }]) {
    const client = fakeClient({ jobId: 'job-1' }, [{ status: 'active' }, done]);
    const res = await getTranscript(client, 'https://youtu.be/dQw4w9WgXcQ', { sleep: noSleep });
    assert.equal(res.text, 'ok');
  }
});

test('reports failures clearly', async () => {
  const url = 'https://youtu.be/dQw4w9WgXcQ';
  await assert.rejects(getTranscript(fakeClient({ error: 'transcript-unavailable' }), url), /No transcript/);
  await assert.rejects(getTranscript(fakeClient({ jobId: 'j' }, [{ status: 'failed' }]), url, { sleep: noSleep }), /could not create/);
  await assert.rejects(
    getTranscript(fakeClient({ jobId: 'j' }, [{ status: 'queued' }]), url, { sleep: noSleep, maxPolls: 1 }),
    /Timed out/
  );
  await assert.rejects(getTranscript(fakeClient({}), 'https://example.com/v'), /video link/);
});

test('builds a note with an optional summary', () => {
  const base = { link: 'https://youtu.be/x', platform: 'youtube', lang: 'en', text: 'One. Two.' };
  assert.ok(!buildNote(base).includes('## Summary'));
  assert.match(buildNote({ ...base, summary: '- point' }), /## Summary\n\n- point\n\n## Transcript/);
  assert.equal(toParagraphs('One. Two. Three.', 6), 'One. Two.\n\nThree.');
});

test('makes a safe file name', () => {
  const date = new Date('2026-01-02T00:00:00Z');
  assert.equal(fileName('youtube', 'https://www.youtube.com/watch?v=abc123', date), '2026-01-02-youtube-abc123.md');
  assert.equal(fileName('tiktok', 'https://www.tiktok.com/@a/video/..%2F..', date), '2026-01-02-tiktok-2F.md');
});

test('sends the Gemini key in a header, not in the URL', async () => {
  let seen;
  const fetchFn = async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '- hi' }] } }] }) };
  };
  assert.equal(await summarize('text', { apiKey: 'secret', fetchFn }), '- hi');
  assert.ok(!seen.url.includes('secret'));
  assert.equal(seen.init.headers['x-goog-api-key'], 'secret');
});
