// Get the transcript of a video link through the Supadata SDK.

const PLATFORMS = [
  { name: 'youtube', hosts: ['youtube.com', 'youtu.be'] },
  { name: 'tiktok', hosts: ['tiktok.com'] },
  { name: 'facebook', hosts: ['facebook.com', 'fb.watch'] },
];

export const detectPlatform = (link) => {
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const found = PLATFORMS.find((p) => p.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
  return found ? found.name : null;
};

const toText = (content) => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((chunk) => chunk?.text ?? '').join(' ');
  return '';
};

const finish = (platform, data) => {
  const text = toText(data?.content).replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('No transcript is available for this video.');
  return { platform, text, lang: data.lang ?? '' };
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const getTranscript = async (client, link, { sleep = wait, intervalMs = 2000, maxPolls = 60 } = {}) => {
  const platform = detectPlatform(link);
  if (!platform) throw new Error('Please give a YouTube, TikTok or Facebook video link.');

  // YouTube: only use existing captions (cheapest). TikTok and Facebook often have none, so let Supadata generate them.
  const mode = platform === 'youtube' ? 'native' : 'auto';
  const first = await client.transcript({ url: link, text: true, mode });

  // Long videos come back as a job that has to be polled.
  if (!first?.jobId) return finish(platform, first);

  for (let i = 0; i < maxPolls; i += 1) {
    await sleep(intervalMs);
    const job = await client.transcript.getJobStatus(first.jobId);
    // The transcript is either under `result` or at the top level of the job.
    if (job.status === 'completed') return finish(platform, job.result ?? job);
    if (job.status === 'failed') throw new Error('Supadata could not create a transcript for this video.');
  }
  throw new Error('Timed out while waiting for the transcript. Try a shorter video.');
};
