import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseRecipients } from '../parser';

const ready = (input: string) =>
  parseRecipients(input).recipients.map(r => [r.displayName ?? '', r.email]);

describe('Apostrophes are not quotes', () => {
  it("does not let O'Brien swallow the rest of the list", () => {
    for (const sep of [', ', '; ', '\n']) {
      const input = ["Sean O'Brien <sean@example.com>", 'max@example.com', 'eva@example.com'].join(sep);
      assert.deepEqual(ready(input), [
        ["Sean O'Brien", 'sean@example.com'],
        ['', 'max@example.com'],
        ['', 'eva@example.com'],
      ]);
      assert.equal(parseRecipients(input).reviewItems.length, 0);
    }
  });

  it('handles a name that starts with an apostrophe', () => {
    assert.deepEqual(ready("'s-Hertogenbosch Info <info@example.nl>; max@example.com"), [
      ["'s-Hertogenbosch Info", 'info@example.nl'],
      ['', 'max@example.com'],
    ]);
  });

  it('still keeps commas inside a single-quoted name', () => {
    assert.deepEqual(ready("'Doe, Jane' <jane@example.com>; max@example.com"), [
      ['Doe, Jane', 'jane@example.com'],
      ['', 'max@example.com'],
    ]);
  });
});

describe('Quoted addresses', () => {
  it('takes the address without the surrounding quotes', () => {
    assert.deepEqual(ready(`'max@example.com'; "eva@example.com"`), [
      ['', 'max@example.com'],
      ['', 'eva@example.com'],
    ]);
  });

  it('sends an address with a stray quote to review', () => {
    const result = parseRecipients("max@example.com'");
    assert.equal(result.recipients.length, 0);
    assert.equal(result.reviewItems.length, 1);
    assert.equal(result.reviewItems[0].originalText, "max@example.com'");
  });
});

describe('German Outlook headers', () => {
  it('reads Von and An like From and To', () => {
    const input = 'Von: Anna Beispiel <anna@example.de>\nAn: max@example.de; eva@example.de\nCc: ole@example.de';
    assert.deepEqual(ready(input), [
      ['Anna Beispiel', 'anna@example.de'],
      ['', 'max@example.de'],
      ['', 'eva@example.de'],
      ['', 'ole@example.de'],
    ]);
  });

  it('keeps date and subject text visible in review', () => {
    const result = parseRecipients('Gesendet: Montag\nBetreff: Hallo\nAn: max@example.de');
    assert.equal(result.recipients.length, 1);
    assert.deepEqual(result.reviewItems.map(r => r.originalText), ['Gesendet: Montag', 'Betreff: Hallo']);
  });

  it('does not treat the bare words An or Von as headers', () => {
    assert.equal(parseRecipients('An').reviewItems.length, 1);
    assert.equal(parseRecipients('Von').reviewItems.length, 1);
  });
});

describe('Quoted names after a header', () => {
  it('keeps the comma inside a quoted name after a header label', () => {
    for (const label of ['An', 'To', 'Cc', 'Von', 'Antwort an']) {
      const input = `${label}: 'Doe, Jane' <jane@example.com>; 'Roe, Max' <max@example.com>`;
      assert.deepEqual(ready(input), [
        ['Doe, Jane', 'jane@example.com'],
        ['Roe, Max', 'max@example.com'],
      ]);
      assert.equal(parseRecipients(input).reviewItems.length, 0);
    }
  });

  it('keeps an apostrophe inside a quoted name', () => {
    for (const label of ['', 'An: ']) {
      const input = `${label}'O'Brien, Sean' <sean@example.com>; max@example.com`;
      assert.deepEqual(ready(input), [
        ["O'Brien, Sean", 'sean@example.com'],
        ['', 'max@example.com'],
      ]);
      assert.equal(parseRecipients(input).reviewItems.length, 0);
    }
  });
});

describe('Metadata headers are not recipients', () => {
  const review = (input: string) => parseRecipients(input).reviewItems.map(r => r.originalText);

  it('never takes an address from a subject or date line', () => {
    for (const label of ['Betreff', 'Subject', 'Gesendet', 'Sent', 'Datum', 'Date', 'BETREFF', 'Subject ']) {
      for (const value of [' max@example.com', 'max@example.com', '\tMax <max@example.com>', ' a@example.com; b@example.com']) {
        const input = `${label}:${value}`;
        assert.deepEqual(ready(input), [], input);
        assert.deepEqual(review(input), [input]);
      }
    }
  });

  it('offers no address to add and keeps the original text', () => {
    const [item] = parseRecipients('Betreff: Frage an max@example.com, bitte').reviewItems;
    assert.equal(item.originalText, 'Betreff: Frage an max@example.com, bitte');
    assert.equal(item.suggestedEmail, undefined);
  });

  it('does not let a quote in the subject swallow the next lines', () => {
    const input = 'Betreff: Angebot "Sommer\nAn: max@example.com; eva@example.com';
    assert.deepEqual(ready(input), [['', 'max@example.com'], ['', 'eva@example.com']]);
    assert.deepEqual(review(input), ['Betreff: Angebot "Sommer']);
  });

  it('recognises a metadata header after a delimiter', () => {
    const input = 'An: max@example.com; Betreff: eva@example.com';
    assert.deepEqual(ready(input), [['', 'max@example.com']]);
    assert.deepEqual(review(input), ['Betreff: eva@example.com']);
  });

  it('treats the line after a lone subject label as its value', () => {
    assert.deepEqual(ready('Betreff:\nmax@example.com\nAn:\neva@example.com'), [['', 'eva@example.com']]);
    assert.deepEqual(ready('Betreff:\nAn: max@example.com'), [['', 'max@example.com']]);
    assert.deepEqual(ready('Betreff:\r\n\r\nmax@example.com'), [['', 'max@example.com']]);
  });

  it('reports the exact source range', () => {
    const input = 'An: max@example.com\r\n  Betreff: eva@example.com  \r\nCc: ole@example.com';
    for (const item of parseRecipients(input).reviewItems) {
      assert.equal(input.slice(...item.sourceRange), item.originalText);
    }
    assert.deepEqual(ready(input), [['', 'max@example.com'], ['', 'ole@example.com']]);
  });

  it('keeps indented continuation lines with the metadata header', () => {
    for (const nl of ['\r\n', '\n']) {
      const input = `Subject: Question${nl} max@example.com${nl}To: eva@example.com`;
      assert.deepEqual(ready(input), [['', 'eva@example.com']]);
      assert.deepEqual(review(input), [`Subject: Question${nl} max@example.com`]);
    }
  });

  it('follows several continuation lines, tabs and a lone label', () => {
    for (const subject of [
      'Betreff: Frage\n\ta@example.com; b@example.com\n  "c@example.com',
      'Betreff:\n max@example.com\n eva@example.com',
      'Subject: Re\n To: max@example.com',
    ]) {
      const input = `${subject}\nAn: ole@example.com`;
      assert.deepEqual(ready(input), [['', 'ole@example.com']], input);
      assert.deepEqual(review(input), [subject]);
    }
  });

  it('ends at a blank line and at a line that is not indented deeper', () => {
    assert.deepEqual(ready('Subject: Hi\n\n max@example.com'), [['', 'max@example.com']]);
    assert.deepEqual(ready('Subject: Hi\n   \n max@example.com'), [['', 'max@example.com']]);
    assert.deepEqual(ready('  Subject: Hi\n  To: max@example.com'), [['', 'max@example.com']]);
    assert.deepEqual(ready('Subject: Hi\nmax@example.com'), [['', 'max@example.com']]);
  });
});
