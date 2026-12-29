import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import path from 'node:path';
import ts from 'typescript';
import { expect } from 'vitest';
import * as zod from 'zod';
import { toJsonSchema } from './emit-json-schema.ts';
import { toTypeScript } from './emit-typescript.ts';
import { toZod } from './emit-zod.ts';
import { infer } from './infer.ts';
import type { Model } from './model.ts';
import { parseSamples } from './parse.ts';
import { buildZodSchema } from './runtime-zod.ts';

// Virtual files live inside the project so that `import "zod"` resolves to node_modules.
const VIRTUAL_DIR = path.resolve(import.meta.dirname, '__virtual__');

export function typecheck(files: Record<string, string>, extra: ts.CompilerOptions = {}): string[] {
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

/** JSON text is not a faithful TS literal: `"__proto__"` sets the prototype unless computed. */
const literal = (value: unknown): string =>
  JSON.stringify(value).replaceAll('"__proto__":', '["__proto__"]:');

export const assignSamples = (model: Model, samples: readonly unknown[]): string =>
  samples.map((s, i) => `export const sample${i}: ${model.rootName} = ${literal(s)};`).join('\n');

export function runZodModule(code: string): Record<string, zod.ZodType> {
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

/** Every output must accept the input it was inferred from. */
export function assertSound(text: string, rootName = 'Root'): void {
  const { samples } = parseSamples(text);
  const model = infer(samples, { rootName });
  const files = {
    'types.ts': `${toTypeScript(model)}\n${assignSamples(model, samples)}\n`,
    'schemas.ts': toZod(model),
  };
  expect(typecheck(files)).toEqual([]);

  const generated = runZodModule(files['schemas.ts'])[`${model.rootName}Schema`];
  if (!generated) throw new Error('missing root schema');
  const runtime = buildZodSchema(model);
  const ajv = new Ajv2020({ strict: false, ownProperties: true });
  addFormats(ajv);
  const jsonSchema = ajv.compile(JSON.parse(JSON.stringify(toJsonSchema(model))) as object);
  for (const sample of samples) {
    expect(generated.safeParse(sample).error?.issues).toBeUndefined();
    expect(runtime.safeParse(sample).error?.issues).toBeUndefined();
    expect(jsonSchema(sample), JSON.stringify(jsonSchema.errors)).toBe(true);
  }
}
