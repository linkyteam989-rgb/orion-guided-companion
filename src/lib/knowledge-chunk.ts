// Splits a knowledge document into retrievable pieces. Pure, shared by the upload route and its tests.

export interface KnowledgeChunk {
  heading: string;
  content: string;
}

const MAX_CHARS = 1400;

function looksLikeHeading(line: string): boolean {
  const text = line.trim();
  if (text.length < 3 || text.length > 90) return false;
  if (/^#{1,4}\s/.test(text)) return true;
  if (/^ENTRADA\s+\d+/i.test(text)) return true;
  if (/^\d{1,2}(\.\d{1,2})?\.?\s+\S/.test(text) && !/[.:;,]$/.test(text)) return true;
  const letters = text.replace(/[^\p{L}]/gu, "");
  return letters.length >= 4 && letters === letters.toUpperCase();
}

function cleanHeading(line: string): string {
  return line
    .trim()
    .replace(/^#{1,4}\s+/, "")
    .replace(/\*\*/g, "");
}

/** Returns the document as chunks of at most 1,400 characters, each carrying the heading it sits under. */
export function chunkKnowledge(text: string): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  let heading = "";
  let buffer = "";

  const flush = () => {
    const content = buffer.trim();
    if (content.length > 0) chunks.push({ heading, content });
    buffer = "";
  };

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^[=#\-_*\s]{4,}$/.test(line)) continue;
    if (looksLikeHeading(line)) {
      flush();
      heading = cleanHeading(line);
      continue;
    }
    let rest = line;
    while (rest.length > MAX_CHARS) {
      flush();
      buffer = rest.slice(0, MAX_CHARS);
      flush();
      rest = rest.slice(MAX_CHARS);
    }
    if (buffer.length + rest.length + 1 > MAX_CHARS) flush();
    buffer += (buffer ? "\n" : "") + rest;
  }
  flush();
  return chunks;
}
