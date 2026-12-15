import { describe, expect, it } from 'vitest';
import { detectFormat } from './formats.ts';

describe('detectFormat', () => {
  it.each([
    ['2026-12-15T10:00:00Z', 'date-time'],
    ['2026-12-15T10:00:00.123Z', 'date-time'],
    ['2026-12-15T10:00:00-03:00', 'date-time'],
    ['2026-12-15', 'date'],
    ['ana.souza@example.com', 'email'],
    ['6f1c2a8e-3b4d-4c5e-9f60-718293a4b5c6', 'uuid'],
    ['https://github.com/octocat?tab=repos#top', 'uri'],
    ['http://localhost:5173/', 'uri'],
  ])('recognises %s as %s', (value, format) => {
    expect(detectFormat(value)?.format).toBe(format);
  });

  it.each([
    'hello',
    '2026-13-01',
    '2026-12-15 10:00:00',
    '2026-12-15T10:00:00',
    'not@an',
    'a..b@example.com',
    'ftp://example.com',
    'https://',
    '6f1c2a8e-3b4d-0c5e-9f60-718293a4b5c6',
    '12345',
  ])('leaves %s as a plain string', (value) => {
    expect(detectFormat(value)).toBeUndefined();
  });

  it('flags date-times that use a numeric offset', () => {
    expect(detectFormat('2026-12-15T10:00:00+02:00')?.offset).toBe(true);
    expect(detectFormat('2026-12-15T10:00:00Z')?.offset).toBe(false);
  });
});
