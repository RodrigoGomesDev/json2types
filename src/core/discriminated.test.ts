import { describe, expect, it } from 'vitest';
import { assertSound } from './codegen.test-util.ts';
import { toJsonSchema } from './emit-json-schema.ts';
import { toTypeScript } from './emit-typescript.ts';
import { toZod } from './emit-zod.ts';
import { infer } from './infer.ts';
import type { InferOptions } from './model.ts';
import { parseSamples } from './parse.ts';
import { buildZodSchema } from './runtime-zod.ts';

const model = (text: string, options: Partial<InferOptions> = {}) =>
  infer(parseSamples(text).samples, { rootName: 'Event', ...options });

const events = `
  {"type":"view","path":"/a"}
  {"type":"click","target":"cta"}
  {"type":"view","path":"/b"}
  {"type":"buy","amount":9.5}
`;

describe('discriminated unions', () => {
  it('emits one named type per tag value', () => {
    expect(toTypeScript(model(events))).toBe(
      [
        'export interface ViewEvent {\n  type: "view";\n  path: string;\n}',
        'export interface ClickEvent {\n  type: "click";\n  target: string;\n}',
        'export interface BuyEvent {\n  type: "buy";\n  amount: number;\n}',
        'export type Event = ViewEvent | ClickEvent | BuyEvent;',
      ].join('\n\n') + '\n',
    );
  });

  it('emits z.discriminatedUnion and oneOf', () => {
    expect(toZod(model(events))).toContain(
      'export const EventSchema = z.discriminatedUnion("type", [ViewEventSchema, ClickEventSchema, BuyEventSchema]);',
    );
    expect(toJsonSchema(model(events))).toMatchObject({
      oneOf: [{ $ref: '#/$defs/ViewEvent' }, { $ref: '#/$defs/ClickEvent' }, { $ref: '#/$defs/BuyEvent' }],
      $defs: { ViewEvent: { properties: { type: { const: 'view' } } } },
    });
  });

  it('rejects a payload that mixes variants', () => {
    const schema = buildZodSchema(model(events));
    expect(schema.safeParse({ type: 'click', path: '/a' }).success).toBe(false);
    expect(schema.safeParse({ type: 'nope' }).success).toBe(false);
  });

  it('splits on a boolean tag', () => {
    const ts = toTypeScript(model('[{"ok":true,"data":1},{"ok":false,"error":"x"}]'));
    expect(ts).toContain('ok: true;\n  data: number;');
    expect(ts).toContain('ok: false;\n  error: string;');
  });

  it('accepts a key without a conventional name when every variant has its own fields', () => {
    const shapes = '[{"shape":"circle","r":1},{"shape":"square","side":2},{"shape":"circle","r":3}]';
    expect(toZod(model(shapes))).toContain('z.discriminatedUnion("shape"');
  });

  it.each([
    ['variants share the same fields', '[{"type":"a","x":1},{"type":"b","x":2},{"type":"a","x":3}]'],
    [
      'only one value of an unconventional key has its own field',
      '[{"status":"done","at":1},{"status":"open"},{"status":"open"}]',
    ],
    ['the key is missing from some objects', '[{"type":"a","x":1},{"y":2}]'],
    ['every object has its own value of an unconventional key', '[{"sku":"a","x":1},{"sku":"b","y":2}]'],
  ])('keeps one object type when %s', (_label, text) => {
    expect(toZod(model(text))).not.toContain('discriminatedUnion');
  });

  it('can be turned off', () => {
    expect(toZod(model(events, { detectUnions: false }))).not.toContain('discriminatedUnion');
  });

  it.each([
    ['at the root', events],
    ['in a nullable array field', `{"log":[${events.trim().split('\n').join(',')},null]}\n{"log":null}`],
    ['beside other types', '[{"v":{"type":"a","x":1}},{"v":{"type":"b","y":2}},{"v":"s"},{"v":[1]},{}]'],
    ['with inherited keys in a variant', '[{"type":"a","constructor":1},{"type":"a"},{"type":"b","y":2}]'],
    ['with a __proto__ key in a variant', '[{"type":"a","__proto__":1},{"type":"b","y":2}]'],
    ['nested', '[{"kind":"x","p":{"type":"a","m":1}},{"kind":"y","q":{"type":"b","n":1}},{"kind":"x","p":{"type":"c"}}]'],
    ['with a root name equal to a variant name', '[{"type":"event","x":1},{"type":"b","y":2}]'],
  ])('accepts its input %s', (_label, text) => {
    assertSound(text, 'Event');
  });
});
