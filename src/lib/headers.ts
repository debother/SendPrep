/** Headers whose value is a list of people. The label is stripped, the value is parsed. */
export const RECIPIENT_HEADER_REGEX =
  /^(To|Cc|Bcc|From|Reply-To|Organizer|Required|Optional|Invited|Attendees|An|Von|Antwort an|Erforderlich)\s*:\s*/i;

const METADATA_LABELS = 'Sent|Subject|Date|Gesendet|Betreff|Datum';

/** Headers whose value is free text. An address in there is not a recipient. */
export const METADATA_HEADER_REGEX = new RegExp(`^(?:${METADATA_LABELS})\\s*:`, 'i');

/**
 * A metadata header up to the end of its line. If the label stands alone, the next
 * line is its value, unless that line is blank or starts another header.
 */
const METADATA_LINE_REGEX = new RegExp(
  `(?:${METADATA_LABELS})[ \\t]*:` +
    `(?:[ \\t]*\\r?\\n(?![ \\t]*(?:${METADATA_LABELS}|To|Cc|Bcc|From|Reply-To|Organizer|Required|Optional|Invited|Attendees|An|Von|Antwort an|Erforderlich)[ \\t]*:))?` +
    `[^\\r\\n]*`,
  'iy'
);

/** Width of the whitespace a line starts with. A tab counts as eight. */
const indentWidth = (whitespace: string) => whitespace.replace(/\t/g, ' '.repeat(8)).length;

const NEXT_LINE_REGEX = /\r?\n([ \t]*)\S[^\r\n]*/y;

/**
 * Returns the end of the metadata header starting at index, or -1 if there is none.
 *
 * Mail headers wrap long values onto indented lines. A line that is indented deeper than
 * the header's own line therefore still belongs to the header, whatever it contains.
 */
export function metadataHeaderEnd(input: string, index: number): number {
  METADATA_LINE_REGEX.lastIndex = index;
  if (!METADATA_LINE_REGEX.test(input)) return -1;
  let end = METADATA_LINE_REGEX.lastIndex;

  const lineStart = Math.max(input.lastIndexOf('\n', index - 1), input.lastIndexOf('\r', index - 1)) + 1;
  const headerIndent = indentWidth(index === 0 ? '' : /^[ \t]*/.exec(input.slice(lineStart, index))![0]);

  for (;;) {
    NEXT_LINE_REGEX.lastIndex = end;
    const next = NEXT_LINE_REGEX.exec(input);
    if (!next || indentWidth(next[1]) <= headerIndent) return end;
    end = NEXT_LINE_REGEX.lastIndex;
  }
}
