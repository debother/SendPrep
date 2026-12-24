import { RECIPIENT_HEADER_REGEX, metadataHeaderEnd } from './headers';

export interface RawToken {
  text: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Finds the quote that closes a single-quoted string opened at index, or -1 if the
 * character is an apostrophe, as in O'Brien or 's-Hertogenbosch.
 *
 * It only opens at the start of a segment (a header label like "An:" may precede it).
 * It closes on the same line, directly before a delimiter, "<", "(" or the line end,
 * so the inner apostrophe in 'O'Brien, Sean' does not close it.
 */
const SINGLE_QUOTED_REGEX = /'(?:[^'\r\n]*|[^\r\n<>@;]*?)'(?=[ \t]*(?:[<(,;\t\r\n]|$))/y;

function singleQuoteEnd(input: string, index: number, tokenStart: number): number {
  const before = input.slice(tokenStart, index).trimStart();
  if (before.replace(RECIPIENT_HEADER_REGEX, '').trim() !== '') return -1;
  SINGLE_QUOTED_REGEX.lastIndex = index;
  return SINGLE_QUOTED_REGEX.test(input) ? SINGLE_QUOTED_REGEX.lastIndex - 1 : -1;
}

/**
 * Tokenizes raw text into candidate segments while respecting:
 * - Quoted strings (e.g. "Doe, John")
 * - Angle brackets (e.g. <max@example.com>)
 * - Parentheses (e.g. (Display Name))
 * - Delimiters: commas, semicolons, newlines
 * - Metadata headers (e.g. "Betreff: ..."), kept as one segment up to the line end
 */
export function tokenizeInput(input: string): RawToken[] {
  const tokens: RawToken[] = [];
  const len = input.length;
  let tokenStart = 0;
  let inQuotes = false;
  let quoteEnd = -1; // position of the closing single quote
  let quoteChar = '';
  let inAngleBrackets = false;
  let inParentheses = false;

  for (let i = 0; i < len; i++) {
    const char = input[i];

    // The value of a metadata header is free text, so quotes and delimiters mean nothing in it
    if (!inQuotes && /\S/.test(char) && input.slice(tokenStart, i).trim() === '') {
      const end = metadataHeaderEnd(input, i);
      if (end !== -1) {
        tokens.push({ text: input.slice(i, end).trimEnd(), startIndex: i, endIndex: i + input.slice(i, end).trimEnd().length });
        tokenStart = end;
        i = end - 1;
        continue;
      }
    }

    // Handle quotes
    if ((char === '"' || char === "'") && !inAngleBrackets) {
      if (!inQuotes) {
        if (char === "'") quoteEnd = singleQuoteEnd(input, i, tokenStart);
        if (char === '"' || quoteEnd !== -1) {
          inQuotes = true;
          quoteChar = char;
        }
      } else if (char === quoteChar && (char === '"' || i === quoteEnd)) {
        inQuotes = false;
        quoteChar = '';
      }
    }
    // Handle angle brackets & parentheses (only when not in quotes)
    else if (!inQuotes) {
      if (char === '<') {
        inAngleBrackets = true;
      } else if (char === '>') {
        inAngleBrackets = false;
      } else if (char === '(') {
        inParentheses = true;
      } else if (char === ')') {
        inParentheses = false;
      }
    }

    const isNewline = char === '\n' || char === '\r';

    // Newlines reset unclosed brackets/parentheses from preceding lines
    if (isNewline) {
      inAngleBrackets = false;
      inParentheses = false;
    }

    // Comma / Semicolon / Newline delimiter
    // Only split when NOT inside quotes, angle brackets, or parentheses
    const isDelimiter =
      !inQuotes &&
      ((!inAngleBrackets && !inParentheses && (char === ',' || char === ';')) || isNewline);

    if (isDelimiter) {
      if (i > tokenStart) {
        const raw = input.slice(tokenStart, i);
        if (raw.trim().length > 0) {
          const leadingWs = raw.search(/\S/);
          const trailingWs = raw.length - raw.trimEnd().length;
          tokens.push({
            text: raw.trim(),
            startIndex: tokenStart + (leadingWs >= 0 ? leadingWs : 0),
            endIndex: i - trailingWs,
          });
        }
      }
      tokenStart = i + 1;
    }
  }

  // Push remainder
  if (tokenStart < len) {
    const raw = input.slice(tokenStart, len);
    if (raw.trim().length > 0) {
      const leadingWs = raw.search(/\S/);
      const trailingWs = raw.length - raw.trimEnd().length;
      tokens.push({
        text: raw.trim(),
        startIndex: tokenStart + (leadingWs >= 0 ? leadingWs : 0),
        endIndex: len - trailingWs,
      });
    }
  }

  return tokens;
}
