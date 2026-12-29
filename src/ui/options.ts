import type { TypeScriptOptions } from '../core/index.ts';

export interface AppOptions {
  readonly rootName: string;
  readonly declaration: TypeScriptOptions['declaration'];
  readonly optionalStyle: TypeScriptOptions['optionalStyle'];
  readonly readonly: boolean;
  readonly exportKeyword: boolean;
  readonly detectEnums: boolean;
  readonly enumThreshold: number;
  readonly detectFormats: boolean;
  readonly detectUnions: boolean;
}

export const defaultOptions: AppOptions = {
  rootName: 'Order',
  declaration: 'interface',
  optionalStyle: 'optional',
  readonly: false,
  exportKeyword: true,
  detectEnums: true,
  enumThreshold: 6,
  detectFormats: true,
  detectUnions: true,
};

const STORAGE_KEY = 'json2types:options';

export function loadOptions(): AppOptions {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof stored !== 'object' || stored === null) return defaultOptions;
    const merged = { ...defaultOptions };
    for (const key of Object.keys(defaultOptions) as (keyof AppOptions)[]) {
      const value = (stored as Record<string, unknown>)[key];
      if (typeof value === typeof defaultOptions[key]) Object.assign(merged, { [key]: value });
    }
    return merged;
  } catch {
    return defaultOptions;
  }
}

export function saveOptions(options: AppOptions): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Storage can be unavailable (private mode); options then last for the session only.
  }
}
