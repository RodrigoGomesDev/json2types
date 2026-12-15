import { describe, expect, it } from 'vitest';
import { toTypeScript } from './emit-typescript.ts';
import { orderModel } from './fixtures.test-util.ts';
import { infer } from './infer.ts';

describe('toTypeScript', () => {
  it('emits interfaces with optional, nullable, enum and quoted members', () => {
    expect(toTypeScript(orderModel())).toBe(`export interface Customer {
  email: string;
  name: string;
}

export interface Item {
  sku: string;
  qty: number;
  gift?: boolean;
}

export interface Order {
  id: string;
  status: "paid" | "pending";
  total: number;
  placed_at: string;
  customer: Customer;
  items: Item[];
  tags: unknown[];
  "x-trace": string;
  note: string | null;
  coupon?: string;
}
`);
  });

  it('emits type aliases when asked', () => {
    const out = toTypeScript(infer([{ a: 1 }]), { declaration: 'type' });
    expect(out).toBe('export type Root = {\n  a: number;\n};\n');
  });

  it('spells out undefined for exactOptionalPropertyTypes', () => {
    const out = toTypeScript(infer([{ a: 1 }, {}]), { optionalStyle: 'optional-undefined' });
    expect(out).toContain('  a?: number | undefined;');
  });

  it('marks members and arrays readonly', () => {
    const out = toTypeScript(infer([{ grid: [[1]], tags: ['a', 1] }]), { readonly: true });
    expect(out).toContain('  readonly grid: readonly (readonly number[])[];');
    expect(out).toContain('  readonly tags: readonly (string | number)[];');
  });

  it('omits the export keyword when asked', () => {
    expect(toTypeScript(infer([{ a: 1 }]), { exportKeyword: false })).toMatch(/^interface Root/);
  });

  it('parenthesises unions and enums inside arrays', () => {
    const samples = [{ v: ['x', 'y', 1] }, { e: ['on', 'off', 'on'] }];
    const out = toTypeScript(infer(samples));
    expect(out).toContain('v?: (string | number)[];');
    expect(out).toContain('e?: ("on" | "off")[];');
  });

  it('emits an alias for non-object roots', () => {
    expect(toTypeScript(infer([[{ id: 1 }]]))).toBe(
      'export interface RootItem {\n  id: number;\n}\n\nexport type Root = RootItem[];\n',
    );
    expect(toTypeScript(infer(['a', null]))).toBe('export type Root = string | null;\n');
  });

  it('emits Record<string, unknown> for empty objects', () => {
    expect(toTypeScript(infer([{ meta: {} }]))).toContain('meta: Record<string, unknown>;');
  });
});
