// Build the Markdown note and its file name.

// Break a long transcript into readable paragraphs at sentence ends.
export const toParagraphs = (text, size = 600) => {
  const paragraphs = [];
  let current = '';
  for (const sentence of text.split(/(?<=[.!?。！？])\s*/)) {
    current = current ? `${current} ${sentence}` : sentence;
    if (current.length >= size) {
      paragraphs.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) paragraphs.push(current.trim());
  return paragraphs.join('\n\n');
};

export const fileName = (platform, link, date = new Date()) => {
  const url = new URL(link);
  const last = url.searchParams.get('v') ?? url.pathname.split('/').filter(Boolean).pop() ?? 'video';
  const id = last.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'video';
  return `${date.toISOString().slice(0, 10)}-${platform}-${id}.md`;
};

export const buildNote = ({ link, platform, lang, text, summary }) => {
  const parts = [`# Video note (${platform})`, `Source: <${link}>${lang ? `  \nLanguage: ${lang}` : ''}`];
  if (summary) parts.push('## Summary', summary.trim());
  parts.push('## Transcript', toParagraphs(text));
  return `${parts.join('\n\n')}\n`;
};
