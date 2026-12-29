import { useMemo } from 'react';
import { JsonSyntaxError, buildZodSchema, infer, parseSamples, toJsonSchema, toTypeScript, toZod } from '../core/index.ts';
import type { InputKind, Model } from '../core/index.ts';
import type { AppOptions } from './options.ts';
import type { z } from 'zod';

export interface Conversion {
  readonly samples: readonly unknown[];
  readonly kind: InputKind;
  readonly model: Model;
  readonly typescript: string;
  readonly zod: string;
  readonly jsonSchema: string;
  readonly schema: z.ZodType;
}

export interface InputError {
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
}

export type ConversionResult = { ok: true; value: Conversion } | { ok: false; error: InputError };

export function convert(text: string, options: AppOptions): ConversionResult {
  try {
    const { samples, kind } = parseSamples(text);
    const model = infer(samples, {
      rootName: options.rootName.trim() || 'Root',
      detectEnums: options.detectEnums,
      enumThreshold: options.enumThreshold,
      detectFormats: options.detectFormats,
      detectUnions: options.detectUnions,
    });
    return {
      ok: true,
      value: {
        samples,
        kind,
        model,
        typescript: toTypeScript(model, options),
        zod: toZod(model, { exportKeyword: options.exportKeyword }),
        jsonSchema: JSON.stringify(toJsonSchema(model), null, 2) + '\n',
        schema: buildZodSchema(model),
      },
    };
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      return { ok: false, error: { message: error.reason, line: error.line, column: error.column } };
    }
    return { ok: false, error: { message: error instanceof Error ? error.message : String(error) } };
  }
}

export function useConversion(text: string, options: AppOptions): ConversionResult {
  return useMemo(() => convert(text, options), [text, options]);
}
