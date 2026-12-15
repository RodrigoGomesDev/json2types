import { describe, expect, it } from 'vitest';
import { JsonSyntaxError, parseSamples, positionAt } from './parse.ts';

function errorOf(text: string): JsonSyntaxError {
  try {
    parseSamples(text);
  } catch (error) {
    if (error instanceof JsonSyntaxError) return error;
    throw error;
  }
  throw new Error('expected a syntax error');
}

describe('parseSamples', () => {
  it('parses a single object as one sample', () => {
    expect(parseSamples('{"a": 1}')).toEqual({ samples: [{ a: 1 }], kind: 'object' });
  });

  it('splits a top-level array of objects into samples', () => {
    expect(parseSamples('[{"a":1},{"a":2}]')).toEqual({ samples: [{ a: 1 }, { a: 2 }], kind: 'array' });
  });

  it('keeps an array of primitives as a single value', () => {
    expect(parseSamples('[1, 2, 3]')).toEqual({ samples: [[1, 2, 3]], kind: 'value' });
  });

  it('keeps an empty array as a single value', () => {
    expect(parseSamples('[]').kind).toBe('value');
  });

  it('reads NDJSON, one document per line', () => {
    const parsed = parseSamples('{"a":1}\n{"a":2}\n\n{"b":"x"}\n');
    expect(parsed.kind).toBe('documents');
    expect(parsed.samples).toEqual([{ a: 1 }, { a: 2 }, { b: 'x' }]);
  });

  it('reads concatenated pretty-printed documents', () => {
    expect(parseSamples('{\n "a": 1\n}\n{\n "a": [2]\n}').samples).toHaveLength(2);
  });

  it('accepts escapes, unicode and exponents', () => {
    const parsed = parseSamples('{"s":"a\\"b\\u00e9\\n","n":-1.5e+3}');
    expect(parsed.samples[0]).toEqual({ s: 'a"bé\n', n: -1500 });
  });

  it('rejects empty input', () => {
    expect(errorOf('   \n ').reason).toBe('Input is empty');
  });

  it('reports line and column of a missing value', () => {
    const error = errorOf('{\n  "a": 1,\n  "b": }');
    expect([error.line, error.column]).toEqual([3, 8]);
    expect(error.reason).toBe("Unexpected '}', expected a JSON value");
    expect(error.message).toContain('line 3, column 8');
  });

  it('explains trailing commas', () => {
    const error = errorOf('{"a": 1,}');
    expect(error.reason).toBe("Trailing comma before '}'");
    expect(error.column).toBe(9);
    expect(errorOf('[1,]').reason).toBe("Trailing comma before ']'");
  });

  it('explains single-quoted strings and keys', () => {
    expect(errorOf("{'a': 1}").reason).toBe('Property names must use double quotes');
    expect(errorOf("{\"a\": 'x'}").reason).toBe('Strings must use double quotes');
  });

  it('reports a missing comma between properties', () => {
    const error = errorOf('{"a": 1\n "b": 2}');
    expect(error.reason).toBe("Expected ',' or '}' after property value, found '\"'");
    expect([error.line, error.column]).toEqual([2, 2]);
  });

  it('reports unterminated strings at their opening quote', () => {
    const error = errorOf('{"a": "abc\n}');
    expect(error.reason).toBe('Unterminated string');
    expect(error.column).toBe(7);
  });

  it('rejects invalid literals and numbers', () => {
    expect(errorOf('{"a": tru}').reason).toBe("Unexpected 'tru', expected a JSON value");
    expect(errorOf('{"a": 01}').reason).toBe('Invalid number');
    expect(errorOf('{"a": .5}').reason).toBe("Unexpected '.', expected a JSON value");
    expect(errorOf('{"a": undefined}').reason).toBe("Unexpected 'undefined', expected a JSON value");
  });

  it('reports errors in later NDJSON lines with their own line number', () => {
    const error = errorOf('{"a":1}\n{"a":2}\n{"a":}');
    expect(error.line).toBe(3);
  });

  it('rejects invalid escape sequences', () => {
    expect(errorOf('"\\x"').reason).toBe("Invalid escape sequence '\\x'");
  });
});

describe('positionAt', () => {
  it('converts offsets to 1-based line and column', () => {
    expect(positionAt('ab\ncd', 0)).toEqual({ line: 1, column: 1 });
    expect(positionAt('ab\ncd', 4)).toEqual({ line: 2, column: 2 });
  });
});
