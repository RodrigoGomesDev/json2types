import { describe, expect, it } from 'vitest';
import { toZod } from './emit-zod.ts';
import { orderModel } from './fixtures.test-util.ts';
import { infer } from './infer.ts';

describe('toZod', () => {
  it('emits schemas in dependency order with inferred types', () => {
    expect(toZod(orderModel())).toBe(`import { z } from "zod";

export const CustomerSchema = z.object({
  email: z.email(),
  name: z.string(),
});

export const ItemSchema = z.object({
  sku: z.string(),
  qty: z.number().int(),
  gift: z.boolean().optional(),
});

export const OrderSchema = z.object({
  id: z.uuid(),
  status: z.enum(["paid", "pending"]),
  total: z.number(),
  placed_at: z.iso.datetime(),
  customer: CustomerSchema,
  items: z.array(ItemSchema),
  tags: z.array(z.unknown()),
  "x-trace": z.string(),
  note: z.string().nullable(),
  coupon: z.string().optional(),
});

export type Customer = z.infer<typeof CustomerSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Order = z.infer<typeof OrderSchema>;
`);
  });

  it('emits format validators', () => {
    const out = toZod(
      infer([{ d: '2026-01-01', u: 'https://x.dev', t: '2026-01-01T00:00:00+01:00' }]),
    );
    expect(out).toContain('d: z.iso.date(),');
    expect(out).toContain('u: z.url(),');
    expect(out).toContain('t: z.iso.datetime({ offset: true }),');
  });

  it('chains nullable before optional', () => {
    expect(toZod(infer([{ a: null }, { a: 1 }, {}]))).toContain('a: z.number().int().nullable().optional(),');
  });

  it('emits unions, records and nested arrays', () => {
    const out = toZod(infer([{ v: [1, 'x'], meta: {}, grid: [[1.5]] }]));
    expect(out).toContain('v: z.array(z.union([z.string(), z.number().int()])),');
    expect(out).toContain('meta: z.record(z.string(), z.unknown()),');
    expect(out).toContain('grid: z.array(z.array(z.number())),');
  });

  it('can skip exports and inferred types', () => {
    const out = toZod(infer([{ a: 1 }]), { exportKeyword: false, inferredTypes: false });
    expect(out).toBe('import { z } from "zod";\n\nconst RootSchema = z.object({\n  a: z.number().int(),\n});\n');
  });

  it('declares a schema for non-object roots', () => {
    expect(toZod(infer([[1, 2]]))).toContain('export const RootSchema = z.array(z.number().int());');
  });
});
