import { describe, expect, it } from 'vitest';
import { assertSound } from './codegen.test-util.ts';
import { toJsonSchema } from './emit-json-schema.ts';
import { infer } from './infer.ts';
import { parseSamples } from './parse.ts';

describe('generated code accepts its input', () => {
  it.each([
    ['optional keys inherited from Object.prototype', '[{"constructor":1,"toString":"a","valueOf":true},{"x":1}]'],
    ['an array under a key named constructor', '{"constructor":[{"a":1}],"toString":[1]}'],
    ['a __proto__ key', '{"__proto__":"a","b":1}'],
    ['integers beyond the safe range', '{"id":12345678901234567890,"big":1e21,"list":[1,9007199254740992]}'],
    ['dates that do not exist', '{"d":"2026-02-30","l":"2023-02-29","t":"2023-02-29T00:00:00Z"}'],
    ['date-times without seconds', '{"t":"2026-01-01T10:00Z"}'],
    ['emails with a hyphen-terminated label', '{"e":"a@b-.co"}'],
    ['non-RFC 3986 URLs', '[{"u":"https://pt.wikipedia.org/wiki/São"},{"u":"http://a.com/{x}|y"},{"u":"http://a.com/%zz"},{"u":"http://a.com/a#b#c"}]'],
    ['non-ASCII keys', '{"endereço":{"ação":1},"ações":[{"a":1}],"日本":{"b":1}}'],
  ])('%s', (_label, text) => {
    assertSound(text);
  });

  it('a root name that shadows a global', () => {
    assertSound('{"a":{},"b":[1]}', 'Record');
  });
});

describe('structural deduplication', () => {
  it('does not merge an array of a union with a union containing an array', () => {
    assertSound('[{"p":{"k":[{"x":1},"s"]}},{"q":{"k":{"x":1}}},{"q":{"k":["s"]}}]');
  });
});

describe('__proto__ keys', () => {
  it('are kept in the JSON Schema', () => {
    const schema = toJsonSchema(infer(parseSamples('{"__proto__":"a"}').samples));
    expect(JSON.stringify(schema)).toContain('"properties":{"__proto__":{"type":"string"}}');
  });
});

describe('type names', () => {
  it('keeps non-ASCII letters', () => {
    const names = infer(parseSamples('{"endereço":{"a":1},"ações":[{"b":1}],"日本":{"c":1}}').samples).definitions.map(
      (d) => d.name,
    );
    expect(names).toEqual(['Endereço', 'AçõesItem', '日本', 'Root']);
  });
});

describe('input limits', () => {
  it('rejects numbers that overflow to Infinity', () => {
    expect(() => parseSamples('{"n": 1e400}')).toThrow('Number is out of range (line 1, column 7)');
  });

  it('reports excessive nesting instead of overflowing the stack', () => {
    expect(() => parseSamples('['.repeat(20000) + ']'.repeat(20000))).toThrow(/nested deeper than 256 levels/);
  });

  it('stays fast on objects with many distinct keys', () => {
    const samples = Array.from({ length: 20000 }, (_, i) => ({ [`k${i}`]: 1 }));
    const start = performance.now();
    infer(samples);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
