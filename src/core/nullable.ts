import type { TypeNode } from './model.ts';

/**
 * Splits `T | null` into its non-null part and a flag. Emitters use this to
 * prefer idioms like `.nullable()` over a raw union with `null`.
 */
export function splitNullable(node: TypeNode): { inner: TypeNode; nullable: boolean } {
  if (node.kind !== 'union' || !node.variants.some((v) => v.kind === 'null')) {
    return { inner: node, nullable: false };
  }
  const rest = node.variants.filter((v) => v.kind !== 'null');
  const [only] = rest;
  if (only === undefined) return { inner: { kind: 'null' }, nullable: false };
  return { inner: rest.length === 1 ? only : { kind: 'union', variants: rest }, nullable: true };
}
