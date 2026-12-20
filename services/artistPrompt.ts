import { formatArtistMix } from '../constants';
import { PromptFormat, type ArtistPick } from '../types';

const TAG = String.raw`[\w.'+-]+(?:\\?\([\w.'+-]+\\?\))*`;
const WEIGHT = String.raw`\d*\.?\d+`;
const novelAiArtist = new RegExp(String.raw`[{\[]*(?:${WEIGHT}::)?\bartist:[ \t]*${TAG}(?:::)?[}\]]*`, 'gi');
const sdWeightedArtist = new RegExp(String.raw`\([ \t]*by[ \t]+${TAG}(?::${WEIGHT})?[ \t]*\)`, 'gi');
const sdBareArtist = new RegExp(String.raw`(^|[:,][ \t]*)by[ \t]+${TAG}(?=[ \t]*(?:,|$))`, 'gi');
const secondLineLabel = /^(\s*Line\s*2\s*(?:\([^)]*\))?:)[ \t]*/i;

/** Replace model-written artist tags with the selected tags in the positive prompt. */
export function applySelectedArtists(content: string, picks: ArtistPick[], format: PromptFormat): string {
  if (!picks.length) return content;

  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);
  const positiveHeader = lines.findIndex(line => /^\s*\[POSITIVE PROMPT\]\s*$/i.test(line));
  const firstLine = lines.findIndex(line => line.trim());
  let start = Math.max(firstLine, 0);
  if (positiveHeader >= 0) start = positiveHeader + 1;
  else if (/^\s*\x60{3}/.test(lines[start])) start++;
  const boundary = lines.findIndex((line, index) =>
    index >= start && /^\s*(?:\[NEGATIVE PROMPT\]\s*$|\x60{3}\s*$|Text:)/i.test(line));
  const end = boundary < 0 ? lines.length : boundary;
  const natural = format === PromptFormat.NAI_NATURAL;
  const positive = lines.slice(start, end).map(line => {
    let cleaned = line.replace(novelAiArtist, '').replace(sdWeightedArtist, '');
    if (!natural) cleaned = cleaned.replace(sdBareArtist, '$1');
    if (cleaned === line) return line;
    return cleaned.replace(/,[ \t]*(?=,)/g, '').replace(/:[ \t]*,+[ \t]*/g, ': ').replace(/^[ \t,]+|[ \t,]+$/g, '');
  });
  const artistTags = formatArtistMix(picks, format);

  if (natural) {
    const firstSentence = positive.findIndex(line => line.trim());
    const prose = firstSentence < 0 ? [] : positive.slice(firstSentence);
    positive.splice(0, positive.length, artistTags, '', ...prose);
  } else {
    const labeledIndex = positive.findIndex(line => secondLineLabel.test(line));
    const firstTagLine = positive.findIndex(line => line.trim());
    const index = labeledIndex >= 0 ? labeledIndex : Math.max(0, firstTagLine);
    const line = positive[index] ?? '';
    const label = labeledIndex >= 0 ? line.match(secondLineLabel)?.[1] : undefined;
    const tags = label ? line.replace(secondLineLabel, '') : line;
    positive[index] = (label ? label + ' ' : '') + [artistTags, tags].filter(Boolean).join(', ');
  }

  return [...lines.slice(0, start), ...positive, ...lines.slice(end)].join(newline);
}
