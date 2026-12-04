// Splitting a plain-text Wikipedia extract into sections.

export const LEAD_HEADING = '(lead)';

/** Sections with no history in them. The spec's five, plus the usual citation-list headings. */
export const SKIPPED_HEADINGS: readonly string[] = [
  'see also',
  'references',
  'bibliography',
  'further reading',
  'external links',
  'notes',
  'sources',
  'citations',
  'footnotes',
];

/** Text sent to Claude per section is capped at about this many characters (cost and injection-surface cap). */
export const MAX_SECTION_CHARS = 12_000;

export type ExtractSection = {
  readonly heading: string;
  readonly text: string;
};

const LEVEL2_HEADING = /^==\s*([^=].*?)\s*==\s*$/;
const SUB_HEADING = /^={3,}\s*(.*?)\s*={3,}\s*$/;

/**
 * Splits `prop=extracts&explaintext&exsectionformat=wiki` output on level-2 headings. Sub-headings
 * stay inside their section as plain lines. The text before the first heading is the lead.
 */
export function splitExtract(extract: string): ExtractSection[] {
  const sections: { heading: string; lines: string[] }[] = [
    { heading: LEAD_HEADING, lines: [] },
  ];
  for (const line of extract.split(/\r?\n/)) {
    const level2 = LEVEL2_HEADING.exec(line);
    if (level2) {
      sections.push({ heading: level2[1], lines: [] });
      continue;
    }
    const sub = SUB_HEADING.exec(line);
    sections[sections.length - 1].lines.push(sub ? sub[1] : line);
  }
  return sections.map((s) => ({
    heading: s.heading,
    text: s.lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  }));
}

export function isSkippedHeading(heading: string): boolean {
  return SKIPPED_HEADINGS.includes(heading.trim().toLowerCase());
}

/** Cuts at the last paragraph (or sentence) break before `max` characters. */
export function capSectionText(
  text: string,
  max: number = MAX_SECTION_CHARS,
): string {
  if (text.length <= max) {
    return text;
  }
  const head = text.slice(0, max);
  const paragraph = head.lastIndexOf('\n\n');
  if (paragraph > max * 0.6) {
    return head.slice(0, paragraph).trimEnd();
  }
  const sentence = head.lastIndexOf('. ');
  if (sentence > max * 0.6) {
    return head.slice(0, sentence + 1);
  }
  return head.trimEnd();
}

/** Headings as the parse API returns them may hold markup ("<i>Foo</i>"); compare them as plain text. */
export function headingKey(heading: string): string {
  return heading
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
