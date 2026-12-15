import { describe, expect, it } from 'vitest';
import { infer } from './infer.ts';
import type { Field, InferOptions, Model, TypeNode } from './model.ts';

function fields(model: Model, name = model.rootName): Record<string, Field> {
  const def = model.definitions.find((d) => d.name === name);
  if (!def) throw new Error(`no definition ${name}`);
  return Object.fromEntries(def.fields.map((f) => [f.key, f]));
}

const typeOf = (samples: unknown[], key: string, options?: Partial<InferOptions>): TypeNode | undefined =>
  fields(infer(samples, options))[key]?.type;

describe('infer: primitives', () => {
  it('distinguishes integers from floats', () => {
    expect(typeOf([{ n: 1 }, { n: 2 }], 'n')).toEqual({ kind: 'integer' });
    expect(typeOf([{ n: 1 }, { n: 2.5 }], 'n')).toEqual({ kind: 'number' });
  });

  it('treats 1.0 as an integer, as JSON.parse does', () => {
    expect(typeOf([{ n: 1.0 }], 'n')).toEqual({ kind: 'integer' });
  });

  it('infers booleans and null', () => {
    expect(typeOf([{ b: true }], 'b')).toEqual({ kind: 'boolean' });
    expect(typeOf([{ x: null }], 'x')).toEqual({ kind: 'null' });
  });

  it('infers a non-object root', () => {
    expect(infer([42]).root).toEqual({ kind: 'integer' });
    expect(infer(['a', 1]).root).toEqual({ kind: 'union', variants: [{ kind: 'string' }, { kind: 'integer' }] });
  });
});

describe('infer: merging samples', () => {
  it('makes fields missing from some samples optional', () => {
    const f = fields(infer([{ a: 1, b: 'x' }, { a: 2 }]));
    expect(f.a?.optional).toBe(false);
    expect(f.b?.optional).toBe(true);
  });

  it('adds null to the type when null was seen', () => {
    expect(typeOf([{ a: 'x' }, { a: null }], 'a')).toEqual({
      kind: 'union',
      variants: [{ kind: 'string' }, { kind: 'null' }],
    });
  });

  it('turns conflicting types into a union', () => {
    expect(typeOf([{ a: 'x' }, { a: 1 }, { a: true }], 'a')).toEqual({
      kind: 'union',
      variants: [{ kind: 'string' }, { kind: 'integer' }, { kind: 'boolean' }],
    });
  });

  it('keeps fields in first-seen order', () => {
    const model = infer([{ b: 1, a: 1 }, { c: 1, a: 2 }]);
    expect(model.definitions[0]?.fields.map((f) => f.key)).toEqual(['b', 'a', 'c']);
  });

  it('merges nested objects field by field', () => {
    const model = infer([{ user: { id: 1 } }, { user: { id: 2, name: 'x' } }]);
    expect(fields(model, 'User').name?.optional).toBe(true);
  });

  it('merges arrays of differently shaped objects into one element type', () => {
    const model = infer([{ items: [{ a: 1 }, { b: 'x' }] }]);
    const item = fields(model, 'Item');
    expect(item.a?.optional).toBe(true);
    expect(item.b?.optional).toBe(true);
  });

  it('types empty arrays as unknown[] until elements are seen', () => {
    expect(typeOf([{ tags: [] }], 'tags')).toEqual({ kind: 'array', items: { kind: 'unknown' } });
    expect(typeOf([{ tags: [] }, { tags: ['a'] }], 'tags')).toEqual({ kind: 'array', items: { kind: 'string' } });
  });

  it('types empty objects as records', () => {
    expect(typeOf([{ meta: {} }], 'meta')).toEqual({ kind: 'record' });
  });

  it('keeps mixed arrays as arrays of unions', () => {
    expect(typeOf([{ v: [1, 'a', null] }], 'v')).toEqual({
      kind: 'array',
      items: { kind: 'union', variants: [{ kind: 'string' }, { kind: 'integer' }, { kind: 'null' }] },
    });
  });

  it('is unaffected by sample order apart from key order', () => {
    const a = [{ id: 1, tags: ['x'] }, { id: 2.5, name: null }];
    const forward = infer(a);
    const backward = infer([...a].reverse());
    const sortFields = (m: Model) => m.definitions.map((d) => [...d.fields].sort((x, y) => x.key.localeCompare(y.key)));
    expect(sortFields(forward)).toEqual(sortFields(backward));
  });

  it('records the sample count', () => {
    expect(infer([{}, {}, {}]).sampleCount).toBe(3);
  });
});

describe('infer: string formats', () => {
  it('detects formats shared by every value', () => {
    const samples = [
      { at: '2026-01-01T00:00:00Z', day: '2026-01-01', mail: 'a@b.co', id: '6f1c2a8e-3b4d-4c5e-9f60-718293a4b5c6', site: 'https://x.dev' },
    ];
    const f = fields(infer(samples));
    expect(f.at?.type).toEqual({ kind: 'string', format: 'date-time' });
    expect(f.day?.type).toEqual({ kind: 'string', format: 'date' });
    expect(f.mail?.type).toEqual({ kind: 'string', format: 'email' });
    expect(f.id?.type).toEqual({ kind: 'string', format: 'uuid' });
    expect(f.site?.type).toEqual({ kind: 'string', format: 'uri' });
  });

  it('drops the format when values disagree', () => {
    expect(typeOf([{ a: 'a@b.co' }, { a: 'hello' }], 'a')).toEqual({ kind: 'string' });
    expect(typeOf([{ a: '2026-01-01' }, { a: '2026-01-01T00:00:00Z' }], 'a')).toEqual({ kind: 'string' });
  });

  it('remembers numeric UTC offsets on date-times', () => {
    expect(typeOf([{ a: '2026-01-01T00:00:00Z' }, { a: '2026-01-01T00:00:00+02:00' }], 'a')).toEqual({
      kind: 'string',
      format: 'date-time',
      offset: true,
    });
  });

  it('can be switched off', () => {
    expect(typeOf([{ a: 'a@b.co' }], 'a', { detectFormats: false })).toEqual({ kind: 'string' });
  });
});

describe('infer: enums', () => {
  const statuses = ['paid', 'pending', 'paid', 'refunded'].map((status) => ({ status }));

  it('detects small sets of repeated code-like values', () => {
    expect(typeOf(statuses, 'status')).toEqual({ kind: 'enum', values: ['paid', 'pending', 'refunded'] });
  });

  it('requires at least one repeated value', () => {
    expect(typeOf([{ s: 'a' }, { s: 'b' }, { s: 'c' }], 's')).toEqual({ kind: 'string' });
  });

  it('ignores constants and prose', () => {
    expect(typeOf([{ s: 'a' }, { s: 'a' }, { s: 'a' }], 's')).toEqual({ kind: 'string' });
    const names = ['Ana Souza', 'Ana Souza', 'Lucas Lima'].map((s) => ({ s }));
    expect(typeOf(names, 's')).toEqual({ kind: 'string' });
  });

  it('respects the configurable threshold', () => {
    expect(typeOf(statuses, 'status', { enumThreshold: 2 })).toEqual({ kind: 'string' });
  });

  it('can be switched off', () => {
    expect(typeOf(statuses, 'status', { detectEnums: false })).toEqual({ kind: 'string' });
  });

  it('keeps nullability next to the enum', () => {
    expect(typeOf([...statuses, { status: null }], 'status')).toEqual({
      kind: 'union',
      variants: [{ kind: 'enum', values: ['paid', 'pending', 'refunded'] }, { kind: 'null' }],
    });
  });
});

describe('infer: naming and deduplication', () => {
  it('names the root object after the root name, normalised to PascalCase', () => {
    const model = infer([{ a: 1 }], { rootName: 'api response' });
    expect(model.rootName).toBe('ApiResponse');
    expect(model.root).toEqual({ kind: 'ref', name: 'ApiResponse' });
  });

  it('names nested objects after their key and singularizes array keys', () => {
    const model = infer([{ shipping_address: { a: 1 }, line_items: [{ b: 1 }], categories: [{ c: 1 }] }]);
    expect(model.definitions.map((d) => d.name)).toEqual(['ShippingAddress', 'LineItem', 'Category', 'Root']);
  });

  it('shares one type between structurally identical objects', () => {
    const address = { street: 'x', city: 'y' };
    const model = infer([{ shipping: address, billing: { ...address }, offices: [address] }]);
    expect(model.definitions.map((d) => d.name)).toEqual(['Shipping', 'Root']);
    const f = fields(model);
    expect(f.billing?.type).toEqual({ kind: 'ref', name: 'Shipping' });
    expect(f.offices?.type).toEqual({ kind: 'array', items: { kind: 'ref', name: 'Shipping' } });
  });

  it('does not share types whose optionality differs', () => {
    const model = infer([{ a: { x: 1 }, b: { x: 1 } }, { a: { x: 2 }, b: {} }].slice(0, 1));
    expect(model.definitions).toHaveLength(2);
    const differing = infer([{ a: { x: 1, y: 1 }, b: { x: 1 } }, { a: { x: 1, y: 1 }, b: { x: 1, y: 2 } }]);
    expect(differing.definitions.map((d) => d.name)).toEqual(['A', 'B', 'Root']);
  });

  it('resolves name collisions with the parent name', () => {
    const model = infer([{ order: { item: { sku: 'a' } }, cart: { item: { qty: 1 } } }]);
    expect(model.definitions.map((d) => d.name)).toEqual(['Item', 'Order', 'CartItem', 'Cart', 'Root']);
  });

  it('lists definitions after the types they depend on', () => {
    const model = infer([{ a: { b: { c: { d: 1 } } } }]);
    expect(model.definitions.map((d) => d.name)).toEqual(['C', 'B', 'A', 'Root']);
  });

  it('names elements of a root array after the root', () => {
    const model = infer([[{ a: 1 }]]);
    expect(model.root).toEqual({ kind: 'array', items: { kind: 'ref', name: 'RootItem' } });
  });

  it('keeps the root name for the alias when the root is nullable', () => {
    const model = infer([{ a: 1 }, null]);
    expect(model.definitions.map((d) => d.name)).toEqual(['RootObject']);
    expect(model.root).toEqual({ kind: 'union', variants: [{ kind: 'ref', name: 'RootObject' }, { kind: 'null' }] });
  });
});
