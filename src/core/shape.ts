import { detectFormat } from './formats.ts';
import type { StringFormat } from './model.ts';

/**
 * A Shape summarises every value seen at one position of the input (the root,
 * a field, or the elements of an array). Each JSON kind has its own slot, so a
 * shape is effectively a product of small lattices and `join` merges two
 * shapes slot by slot. Join is associative, and commutative up to the order in
 * which keys and values are listed, so the inferred types do not depend on
 * how samples are grouped or ordered.
 */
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
}

export const MAX_TRACKED_VALUES = 64;

export const EMPTY: Shape = {
  count: 0,
  nulls: 0,
  booleans: 0,
  integers: 0,
  floats: 0,
  strings: undefined,
  arrays: undefined,
  objects: undefined,
};

export function shapeOf(value: unknown): Shape {
  if (value === null || value === undefined) return { ...EMPTY, count: 1, nulls: 1 };
  if (typeof value === 'boolean') return { ...EMPTY, count: 1, booleans: 1 };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { ...EMPTY, count: 1, integers: 1 } : { ...EMPTY, count: 1, floats: 1 };
  }
  if (typeof value === 'string') {
    const match = detectFormat(value);
    return {
      ...EMPTY,
      count: 1,
      strings: {
        count: 1,
        values: new Map([[value, 1]]),
        overflow: false,
        formats: new Map([[match?.format ?? 'none', 1]]),
        offset: match?.offset ?? false,
      },
    };
  }
  if (Array.isArray(value)) {
    const items = value.length === 0 ? undefined : value.map(shapeOf).reduce(join);
    return { ...EMPTY, count: 1, arrays: { count: 1, items } };
  }
  if (typeof value === 'object') {
    const fields = new Map<string, Shape>();
    for (const [key, child] of Object.entries(value)) fields.set(key, shapeOf(child));
    return { ...EMPTY, count: 1, objects: { count: 1, fields } };
  }
  throw new TypeError(`Unsupported value of type ${typeof value}`);
}

export function join(a: Shape, b: Shape): Shape {
  return {
    count: a.count + b.count,
    nulls: a.nulls + b.nulls,
    booleans: a.booleans + b.booleans,
    integers: a.integers + b.integers,
    floats: a.floats + b.floats,
    strings: joinOptional(a.strings, b.strings, joinStrings),
    arrays: joinOptional(a.arrays, b.arrays, joinArrays),
    objects: joinOptional(a.objects, b.objects, joinObjects),
  };
}

export function inferShape(samples: readonly unknown[]): Shape {
  return samples.map(shapeOf).reduce(join, EMPTY);
}

function joinOptional<T>(a: T | undefined, b: T | undefined, f: (a: T, b: T) => T): T | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return f(a, b);
}

function addCounts<K>(a: ReadonlyMap<K, number>, b: ReadonlyMap<K, number>, limit = Infinity): [Map<K, number>, boolean] {
  const out = new Map(a);
  let overflow = false;
  for (const [key, n] of b) {
    const existing = out.get(key);
    if (existing !== undefined) out.set(key, existing + n);
    else if (out.size < limit) out.set(key, n);
    else overflow = true;
  }
  return [out, overflow];
}

function joinStrings(a: StringStats, b: StringStats): StringStats {
  const [values, overflow] = addCounts(a.values, b.values, MAX_TRACKED_VALUES);
  return {
    count: a.count + b.count,
    values,
    overflow: overflow || a.overflow || b.overflow,
    formats: addCounts(a.formats, b.formats)[0],
    offset: a.offset || b.offset,
  };
}

function joinArrays(a: ArrayStats, b: ArrayStats): ArrayStats {
  return { count: a.count + b.count, items: joinOptional(a.items, b.items, join) };
}

function joinObjects(a: ObjectStats, b: ObjectStats): ObjectStats {
  const fields = new Map(a.fields);
  for (const [key, shape] of b.fields) {
    const existing = fields.get(key);
    fields.set(key, existing ? join(existing, shape) : shape);
  }
  return { count: a.count + b.count, fields };
}
