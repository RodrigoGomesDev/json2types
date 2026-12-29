import { detectFormat } from './formats.ts';
import type { StringFormat } from './model.ts';

/**
 * A Shape summarises every value seen at one position of the input (the root,
 * a field, or the elements of an array). Each JSON kind has its own slot, and
 * every slot holds counts and first-seen-ordered sets, so the inferred types do
 * not depend on how samples are grouped or ordered (only the order in which
 * keys and values are listed does).
 */
export const MAX_TRACKED_VALUES = 64;

export interface Shape {
  /** Number of values observed at this position. */
  readonly count: number;
  readonly nulls: number;
  readonly booleans: number;
  readonly integers: number;
  readonly floats: number;
  readonly strings: StringStats | undefined;
  readonly arrays: ArrayStats | undefined;
  readonly objects: ObjectStats | undefined;
}

export interface StringStats {
  readonly count: number;
  /** Occurrences per distinct value, in first-seen order; capped at `MAX_TRACKED_VALUES`. */
  readonly values: ReadonlyMap<string, number>;
  /** True once more distinct values were seen than we keep track of. */
  readonly overflow: boolean;
  /** Occurrences per detected format; `none` counts strings without one. */
  readonly formats: ReadonlyMap<StringFormat | 'none', number>;
  /** Whether any date-time carried a numeric UTC offset. */
  readonly offset: boolean;
}

export interface ArrayStats {
  readonly count: number;
  /** Join of every element across every array; `undefined` while all arrays were empty. */
  readonly items: Shape | undefined;
}

export interface ObjectStats {
  readonly count: number;
  /** Shape per key, in first-seen order. A field's `count` is how many objects had it. */
  readonly fields: ReadonlyMap<string, Shape>;
  /** The objects themselves, so that they can be regrouped by a discriminator. */
  readonly members: readonly Readonly<Record<string, unknown>>[];
}

/**
 * Summarises all values of one position in a single pass, collecting the
 * children of every array and object before descending, so the cost is linear
 * in the size of the input.
 */
export function inferShape(values: readonly unknown[]): Shape {
  let nulls = 0;
  let booleans = 0;
  let integers = 0;
  let floats = 0;
  const strings: string[] = [];
  let arrays = 0;
  const elements: unknown[] = [];
  const members: Record<string, unknown>[] = [];

  for (const value of values) {
    if (value === null || value === undefined) nulls++;
    else if (typeof value === 'boolean') booleans++;
    else if (typeof value === 'number') {
      // Beyond the safe range `z.number().int()` rejects, so those are plain numbers.
      if (Number.isSafeInteger(value)) integers++;
      else floats++;
    } else if (typeof value === 'string') strings.push(value);
    else if (Array.isArray(value)) {
      arrays++;
      for (const element of value as unknown[]) elements.push(element);
    } else if (typeof value === 'object') members.push(value as Record<string, unknown>);
    else throw new TypeError(`Unsupported value of type ${typeof value}`);
  }

  return {
    count: values.length,
    nulls,
    booleans,
    integers,
    floats,
    strings: strings.length > 0 ? stringStats(strings) : undefined,
    arrays:
      arrays > 0 ? { count: arrays, items: elements.length > 0 ? inferShape(elements) : undefined } : undefined,
    objects: members.length > 0 ? objectStats(members) : undefined,
  };
}

function stringStats(strings: readonly string[]): StringStats {
  const values = new Map<string, number>();
  const formats = new Map<StringFormat | 'none', number>();
  let overflow = false;
  let offset = false;
  for (const value of strings) {
    const seen = values.get(value);
    if (seen !== undefined) values.set(value, seen + 1);
    else if (values.size < MAX_TRACKED_VALUES) values.set(value, 1);
    else overflow = true;
    const match = detectFormat(value);
    const format = match?.format ?? 'none';
    formats.set(format, (formats.get(format) ?? 0) + 1);
    offset ||= match?.offset ?? false;
  }
  return { count: strings.length, values, overflow, formats, offset };
}

function objectStats(members: readonly Record<string, unknown>[]): ObjectStats {
  const children = new Map<string, unknown[]>();
  for (const member of members) {
    for (const [key, child] of Object.entries(member)) {
      const list = children.get(key);
      if (list) list.push(child);
      else children.set(key, [child]);
    }
  }
  const fields = new Map<string, Shape>();
  for (const [key, list] of children) fields.set(key, inferShape(list));
  return { count: members.length, fields, members };
}
