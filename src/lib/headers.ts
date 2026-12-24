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

/** Returns the end of the metadata header starting at index, or -1 if there is none. */
export function metadataHeaderEnd(input: string, index: number): number {
  METADATA_LINE_REGEX.lastIndex = index;
  return METADATA_LINE_REGEX.test(input) ? METADATA_LINE_REGEX.lastIndex : -1;
}
