import { describe, expect, it } from 'vitest';
import { MAX_TRACKED_VALUES, inferShape } from './shape.ts';

const samples = [
  { id: 1, tags: ['a'], meta: { x: 1 } },
  { id: 2.5, tags: [], meta: null },
  { id: 3, name: 'n', tags: ['b', 'a'] },
];

describe('shape lattice', () => {
  it('counts every kind observed at a position', () => {
    const shape = inferShape([1, 2.5, 'a', null, true, [], {}]);
    expect(shape).toMatchObject({ count: 7, integers: 1, floats: 1, nulls: 1, booleans: 1 });
    expect(shape.strings?.count).toBe(1);
    expect(shape.arrays).toEqual({ count: 1, items: undefined });
    expect(shape.objects?.fields.size).toBe(0);
  });

  it('counts how many objects carried each field', () => {
    const fields = inferShape(samples).objects?.fields;
    expect(fields?.get('id')?.count).toBe(3);
    expect(fields?.get('name')?.count).toBe(1);
    expect(fields?.get('meta')?.nulls).toBe(1);
  });

  it('joins array elements across arrays', () => {
    const tags = inferShape(samples).objects?.fields.get('tags');
    expect(tags?.arrays?.items?.strings?.values).toEqual(new Map([['a', 2], ['b', 1]]));
  });

  it('does not depend on sample order beyond the listing of keys', () => {
    const forward = inferShape(samples).objects?.fields;
    const backward = inferShape([...samples].reverse()).objects?.fields;
    expect(new Set(backward?.keys())).toEqual(new Set(forward?.keys()));
    expect(backward?.get('id')).toEqual(forward?.get('id'));
  });

  it('caps the number of distinct string values it tracks', () => {
    const values = Array.from({ length: MAX_TRACKED_VALUES + 10 }, (_, i) => `v${i}`);
    const strings = inferShape(values).strings;
    expect(strings?.values.size).toBe(MAX_TRACKED_VALUES);
    expect(strings?.overflow).toBe(true);
    expect(strings?.count).toBe(values.length);
  });
});
