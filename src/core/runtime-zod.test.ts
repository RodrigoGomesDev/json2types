import { describe, expect, it } from 'vitest';
import { orderModel, orderSamples } from './fixtures.test-util.ts';
import { infer } from './infer.ts';
import { buildZodSchema } from './runtime-zod.ts';

describe('buildZodSchema', () => {
  it('accepts every sample it was inferred from', () => {
    const schema = buildZodSchema(orderModel());
    for (const sample of orderSamples) expect(schema.safeParse(sample).success).toBe(true);
  });

  it('enforces formats, enums, integers and required fields', () => {
    const schema = buildZodSchema(orderModel());
    const base = orderSamples[0] as Record<string, unknown>;
    expect(schema.safeParse({ ...base, id: 'nope' }).success).toBe(false);
    expect(schema.safeParse({ ...base, status: 'lost' }).success).toBe(false);
    expect(schema.safeParse({ ...base, items: [{ sku: 'A', qty: 1.5 }] }).success).toBe(false);
    const withoutCustomer = { ...base };
    delete withoutCustomer.customer;
    expect(schema.safeParse(withoutCustomer).success).toBe(false);
  });

  it('reports issue paths', () => {
    const schema = buildZodSchema(orderModel());
    const result = schema.safeParse({ ...(orderSamples[0] as object), customer: { email: 'bad', name: 'x' } });
    expect(result.error?.issues[0]?.path).toEqual(['customer', 'email']);
  });

  it('handles non-object and nullable roots', () => {
    expect(buildZodSchema(infer([[1, 2]])).safeParse([3]).success).toBe(true);
    const nullable = buildZodSchema(infer([{ a: 1 }, null]));
    expect(nullable.safeParse(null).success).toBe(true);
    expect(nullable.safeParse({ a: 'x' }).success).toBe(false);
  });

  it('accepts anything where only empty arrays were seen', () => {
    expect(buildZodSchema(infer([{ t: [] }])).safeParse({ t: [1, 'a', {}] }).success).toBe(true);
  });
});
