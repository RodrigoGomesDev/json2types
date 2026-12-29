import { describe, expect, it } from 'vitest';
import { examples } from '../ui/examples.ts';
import { assignSamples, runZodModule, typecheck } from './codegen.test-util.ts';
import { toTypeScript } from './emit-typescript.ts';
import type { TypeScriptOptions } from './emit-typescript.ts';
import type ts from 'typescript';
import { toZod } from './emit-zod.ts';
import { orderModel, orderSamples } from './fixtures.test-util.ts';
import { infer } from './infer.ts';
import { parseSamples } from './parse.ts';

describe('generated TypeScript', () => {
  const variants: [string, Partial<TypeScriptOptions>, ts.CompilerOptions][] = [
    ['interfaces', {}, {}],
    ['type aliases', { declaration: 'type' }, {}],
    ['readonly', { readonly: true }, {}],
    ['explicit undefined', { optionalStyle: 'optional-undefined' }, { exactOptionalPropertyTypes: true }],
  ];

  it.each(variants)('compiles and accepts the samples (%s)', (_label, emitOptions, compilerOptions) => {
    const model = orderModel();
    const code = `${toTypeScript(model, emitOptions)}\n${assignSamples(model, orderSamples)}\n`;
    expect(typecheck({ 'types.ts': code }, compilerOptions)).toEqual([]);
  });

  it('rejects values that contradict the inferred types', () => {
    const model = orderModel();
    const bad = { ...(orderSamples[0] as object), status: 'lost', total: '10' };
    const diagnostics = typecheck({ 'types.ts': `${toTypeScript(model)}\n${assignSamples(model, [bad])}\n` });
    expect(diagnostics.join('\n')).toMatch(/"lost"/);
    expect(diagnostics.join('\n')).toMatch(/string' is not assignable to type 'number/);
  });

  it.each(examples.map((e) => [e.label, e] as const))('accepts the "%s" example', (_label, example) => {
    const { samples } = parseSamples(example.text);
    const model = infer(samples, { rootName: example.rootName });
    expect(typecheck({ 'types.ts': `${toTypeScript(model)}\n${assignSamples(model, samples)}\n` })).toEqual([]);
  });
});

describe('generated Zod', () => {
  it('compiles against the real zod types, and its inferred type matches the TS output', () => {
    const model = orderModel();
    const files = {
      'types.ts': toTypeScript(model),
      'schemas.ts': toZod(model),
      'check.ts': [
        'import type * as T from "./types";',
        'import type * as Z from "./schemas";',
        'export const toTs = (value: Z.Order): T.Order => value;',
        'export const toZod = (value: T.Order): Z.Order => value;',
      ].join('\n'),
    };
    expect(typecheck(files)).toEqual([]);
  });

  it('runs, accepts the samples and rejects invalid data', () => {
    const { OrderSchema } = runZodModule(toZod(orderModel()));
    if (!OrderSchema) throw new Error('missing OrderSchema');
    for (const sample of orderSamples) expect(OrderSchema.safeParse(sample).success).toBe(true);
    expect(OrderSchema.safeParse({ ...(orderSamples[0] as object), id: 'not-a-uuid' }).success).toBe(false);
  });

  it.each(examples.map((e) => [e.label, e] as const))('validates the "%s" example', (_label, example) => {
    const { samples } = parseSamples(example.text);
    const model = infer(samples, { rootName: example.rootName });
    const schema = runZodModule(toZod(model))[`${model.rootName}Schema`];
    if (!schema) throw new Error('missing root schema');
    for (const sample of samples) expect(schema.safeParse(sample).success).toBe(true);
  });
});
