import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as zod from 'zod';
import { examples } from '../ui/examples.ts';
import { toTypeScript } from './emit-typescript.ts';
import type { TypeScriptOptions } from './emit-typescript.ts';
import { toZod } from './emit-zod.ts';
import { orderModel, orderSamples } from './fixtures.test-util.ts';
import { infer } from './infer.ts';
import type { Model } from './model.ts';
import { parseSamples } from './parse.ts';

// Virtual files live inside the project so that `import "zod"` resolves to node_modules.
const VIRTUAL_DIR = path.resolve(import.meta.dirname, '__virtual__');

function typecheck(files: Record<string, string>, extra: ts.CompilerOptions = {}): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    types: [],
    ...extra,
  };
  const virtual = new Map(Object.entries(files).map(([name, text]) => [path.join(VIRTUAL_DIR, name), text]));
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  const readFile = host.readFile.bind(host);
  host.getSourceFile = (fileName, language, ...rest) => {
    const text = virtual.get(fileName);
    return text === undefined ? getSourceFile(fileName, language, ...rest) : ts.createSourceFile(fileName, text, language);
  };
  host.fileExists = (fileName) => virtual.has(fileName) || fileExists(fileName);
  host.readFile = (fileName) => virtual.get(fileName) ?? readFile(fileName);
  host.directoryExists = (dir) => dir === VIRTUAL_DIR || ts.sys.directoryExists(dir);

  const program = ts.createProgram([...virtual.keys()], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => `${path.basename(d.file?.fileName ?? '')}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
}

const assignSamples = (model: Model, samples: readonly unknown[]): string =>
  samples.map((s, i) => `export const sample${i}: ${model.rootName} = ${JSON.stringify(s)};`).join('\n');

function runZodModule(code: string): Record<string, zod.ZodType> {
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports: Record<string, zod.ZodType> = {};
  const requireZod = (id: string) => {
    if (id !== 'zod') throw new Error(`unexpected import ${id}`);
    return zod;
  };
  // Test-only: the app itself never evaluates generated code.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function('require', 'exports', outputText) as (r: typeof requireZod, e: typeof exports) => void;
  run(requireZod, exports);
  return exports;
}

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
