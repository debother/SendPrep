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
