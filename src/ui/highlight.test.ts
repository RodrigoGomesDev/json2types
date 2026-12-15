import { describe, expect, it } from 'vitest';
import { tokenize } from './highlight.ts';

const typesOf = (code: string) => tokenize(code).filter((t) => t.text.trim() !== '').map((t) => [t.type, t.text.trim()]);

describe('tokenize', () => {
  it('round-trips the source text', () => {
    const code = 'export interface A {\n  "x-y"?: string | null; // note\n}\n';
    expect(tokenize(code).map((t) => t.text).join('')).toBe(code);
  });

  it('classifies TypeScript declarations', () => {
    expect(typesOf('export interface Order { id?: number; tags: Tag[] }')).toEqual([
      ['keyword', 'export'],
      ['keyword', 'interface'],
      ['type', 'Order'],
      ['punctuation', '{'],
      ['property', 'id'],
      ['punctuation', '?:'],
      ['keyword', 'number'],
      ['punctuation', ';'],
      ['property', 'tags'],
      ['punctuation', ':'],
      ['type', 'Tag'],
      ['punctuation', '[]'],
      ['punctuation', '}'],
    ]);
  });

  it('classifies Zod calls, JSON keys, strings and numbers', () => {
    const tokens = typesOf('{"a": z.enum(["x"]), "n": -1.5}');
    expect(tokens).toContainEqual(['property', '"a"']);
    expect(tokens).toContainEqual(['function', 'enum']);
    expect(tokens).toContainEqual(['string', '"x"']);
    expect(tokens).toContainEqual(['number', '-1.5']);
  });

  it('does not break on escaped quotes inside strings', () => {
    expect(typesOf('"a\\"b"')).toEqual([['string', '"a\\"b"']]);
  });
});
