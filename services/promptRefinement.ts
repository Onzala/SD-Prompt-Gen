const SECTION_HEADER = /^[ \t]*\[(POSITIVE|NEGATIVE) PROMPT\][ \t]*\r?$/gim;
const FENCE = /^[ \t]*\x60{3}[\w-]*[ \t]*\r?$/gm;

export function applyPromptEdits(original: string, edits: unknown): string {
  if (!Array.isArray(edits)) throw new Error('模型沒有回傳有效的修改片段。');
  const headers = [...original.matchAll(SECTION_HEADER)];
  const fences = [...original.matchAll(FENCE)];
  const endOfBody = fences.length > 1 ? fences[fences.length - 1].index! : original.length;
  const ranges = new Map<string, { start: number; end: number }>();
  const afterLine = (end: number) => original[end] === '\n' ? end + 1 : end;
  const beforeLine = (start: number) => original[start - 1] === '\n' ? start - (original[start - 2] === '\r' ? 2 : 1) : start;
  if (!headers.length) {
    const start = fences.length ? afterLine(fences[0].index! + fences[0][0].length) : 0;
    ranges.set('positive', { start, end: beforeLine(endOfBody) });
  }
  headers.forEach((header, index) => {
    const start = afterLine(header.index! + header[0].length);
    ranges.set(header[1].toLowerCase(), { start, end: beforeLine(headers[index + 1]?.index ?? endOfBody) });
  });
  const replacements = edits.map(edit => {
    const range = edit && ranges.get(edit.section);
    if (!range || typeof edit.before !== 'string' || !edit.before.trim() || typeof edit.after !== 'string' ||
      /^\s*(?:\[(?:POSITIVE|NEGATIVE) PROMPT\]|\x60{3})/im.test(edit.after)) {
      throw new Error('模型回傳的修改片段有誤，請再試一次。');
    }
    const section = original.slice(range.start, range.end);
    const position = section.indexOf(edit.before);
    if (position < 0 || section.indexOf(edit.before, position + 1) >= 0) {
      throw new Error('無法唯一定位要修改的片段，請描述得更具體。');
    }
    const start = range.start + position;
    return { start, end: start + edit.before.length, after: edit.after as string };
  }).sort((a, b) => b.start - a.start);

  let result = original;
  let previousStart = original.length;
  for (const replacement of replacements) {
    if (replacement.end > previousStart) throw new Error('模型回傳的修改片段重疊，請再試一次。');
    result = result.slice(0, replacement.start) + replacement.after + result.slice(replacement.end);
    previousStart = replacement.start;
  }
  return result;
}
