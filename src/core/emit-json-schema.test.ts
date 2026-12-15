import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { toJsonSchema } from './emit-json-schema.ts';
import { orderModel, orderSamples } from './fixtures.test-util.ts';
import { infer } from './infer.ts';

function validator(schema: object) {
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

describe('toJsonSchema', () => {
  it('inlines the root object and moves named types to $defs', () => {
    const schema = toJsonSchema(orderModel());
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.title).toBe('Order');
    expect(schema.type).toBe('object');
    expect(Object.keys(schema.$defs as object)).toEqual(['Customer', 'Item']);
    expect(schema.required).toEqual(['id', 'status', 'total', 'placed_at', 'customer', 'items', 'tags', 'x-trace', 'note']);
  });

  it('maps every node kind', () => {
    const properties = toJsonSchema(orderModel()).properties as Record<string, unknown>;
    expect(properties).toMatchObject({
      id: { type: 'string', format: 'uuid' },
      status: { type: 'string', enum: ['paid', 'pending'] },
      total: { type: 'number' },
      placed_at: { type: 'string', format: 'date-time' },
      customer: { $ref: '#/$defs/Customer' },
      items: { type: 'array', items: { $ref: '#/$defs/Item' } },
      tags: { type: 'array', items: {} },
      note: { type: ['string', 'null'] },
    });
  });

  it('collapses nullable enums into a single enum', () => {
    const samples = ['a', 'b', 'a', null].map((s) => ({ s }));
    expect((toJsonSchema(infer(samples)).properties as Record<string, unknown>).s).toEqual({
      type: ['string', 'null'],
      enum: ['a', 'b', null],
    });
  });

  it('falls back to anyOf for references and enums mixed with other types', () => {
    const props = toJsonSchema(infer([{ r: { x: 1 } }, { r: null }])).properties as Record<string, unknown>;
    expect(props.r).toEqual({ anyOf: [{ $ref: '#/$defs/R' }, { type: 'null' }] });
    const mixed = toJsonSchema(infer(['a', 'b', 'a', 1].map((m) => ({ m })))).properties as Record<string, unknown>;
    expect(mixed.m).toEqual({ anyOf: [{ type: 'string', enum: ['a', 'b'] }, { type: 'integer' }] });
  });

  it('is a valid schema that accepts the samples', () => {
    const validate = validator(toJsonSchema(orderModel()));
    for (const sample of orderSamples) expect(validate(sample), JSON.stringify(validate.errors)).toBe(true);
  });

  it('rejects data that breaks the inferred contract', () => {
    const validate = validator(toJsonSchema(orderModel()));
    expect(validate({ ...(orderSamples[0] as object), status: 'lost' })).toBe(false);
    expect(validate({ ...(orderSamples[0] as object), total: '10' })).toBe(false);
  });

  it('describes non-object roots', () => {
    expect(toJsonSchema(infer([[1, 2]]))).toEqual({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      title: 'Root',
      type: 'array',
      items: { type: 'integer' },
    });
  });
});
