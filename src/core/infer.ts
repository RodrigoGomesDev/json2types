import { defaultInferOptions } from './model.ts';
import type { Field, InferOptions, Model, ObjectType, TypeNode } from './model.ts';
import { NameRegistry, itemName, toPascalCase } from './naming.ts';
import { inferShape } from './shape.ts';
import type { Shape, StringStats } from './shape.ts';

const MAX_ENUM_LITERAL_LENGTH = 40;
// Enum members look like codes (`shipped`, `page_view`, `en-US`), not prose or numbers.
const ENUM_LITERAL = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

/**
 * Intermediate tree: like TypeNode, but objects are still inline and carry a
 * structural signature so identical shapes can share one named type.
 */
type Draft =
  | Exclude<TypeNode, { kind: 'array' | 'union' | 'ref' }>
  | { kind: 'array'; items: Draft }
  | { kind: 'union'; variants: Draft[] }
  | { kind: 'object'; fields: DraftField[]; signature: string; hint: string };

interface DraftField {
  key: string;
  optional: boolean;
  type: Draft;
}

export function infer(samples: readonly unknown[], options: Partial<InferOptions> = {}): Model {
  const opts: InferOptions = { ...defaultInferOptions, ...options };
  const rootName = toPascalCase(opts.rootName);
  const draft = toDraft(inferShape(samples), rootName, opts);
  const { root, definitions } = assignNames(draft, rootName);
  return { rootName, root, definitions, sampleCount: samples.length };
}

function toDraft(shape: Shape, hint: string, opts: InferOptions): Draft {
  const variants: Draft[] = [];

  if (shape.objects) {
    const { count, fields } = shape.objects;
    if (fields.size === 0) {
      variants.push({ kind: 'record' });
    } else {
      const draftFields = [...fields].map(([key, field]): DraftField => ({
        key,
        optional: field.count < count,
        type: toDraft(field, toPascalCase(key), opts),
      }));
      variants.push({ kind: 'object', fields: draftFields, signature: objectSignature(draftFields), hint });
    }
  }
  if (shape.arrays) {
    const { items } = shape.arrays;
    variants.push({ kind: 'array', items: items ? toDraft(items, itemName(hint), opts) : { kind: 'unknown' } });
  }
  if (shape.strings) variants.push(stringDraft(shape.strings, opts));
  if (shape.floats > 0) variants.push({ kind: 'number' });
  else if (shape.integers > 0) variants.push({ kind: 'integer' });
  if (shape.booleans > 0) variants.push({ kind: 'boolean' });
  if (shape.nulls > 0) variants.push({ kind: 'null' });

  const [first] = variants;
  if (first === undefined) return { kind: 'unknown' };
  return variants.length === 1 ? first : { kind: 'union', variants };
}

function stringDraft(stats: StringStats, opts: InferOptions): Draft {
  if (opts.detectFormats && stats.formats.size === 1) {
    const [format] = stats.formats.keys();
    if (format !== undefined && format !== 'none') {
      return stats.offset ? { kind: 'string', format, offset: true } : { kind: 'string', format };
    }
  }
  if (opts.detectEnums && isEnumCandidate(stats, opts.enumThreshold)) {
    return { kind: 'enum', values: [...stats.values.keys()] };
  }
  return { kind: 'string' };
}

/**
 * A field is an enum when it takes a few (but more than one) distinct values
 * that look like codes, and at least one of them repeats. Without the
 * repetition rule three different ids would become `"a" | "b" | "c"`; a single
 * constant value is more likely a coincidence of the samples than a literal.
 */
function isEnumCandidate(stats: StringStats, threshold: number): boolean {
  const distinct = stats.values.size;
  return (
    !stats.overflow &&
    stats.count >= 3 &&
    distinct >= 2 &&
    distinct < stats.count &&
    distinct <= threshold &&
    [...stats.values.keys()].every((v) => v.length <= MAX_ENUM_LITERAL_LENGTH && ENUM_LITERAL.test(v))
  );
}

function signature(draft: Draft): string {
  switch (draft.kind) {
    case 'object':
      return draft.signature;
    case 'array':
      return `${signature(draft.items)}[]`;
    case 'union':
      return draft.variants.map(signature).join('|');
    case 'enum':
      return `enum(${draft.values.map((v) => JSON.stringify(v)).sort().join(',')})`;
    case 'string':
      return draft.format ? `string:${draft.format}${draft.offset ? '+offset' : ''}` : 'string';
    default:
      return draft.kind;
  }
}

function objectSignature(fields: readonly DraftField[]): string {
  const parts = fields.map((f) => `${JSON.stringify(f.key)}${f.optional ? '?' : ''}:${signature(f.type)}`);
  return `{${parts.sort().join(',')}}`;
}

/**
 * Walks the draft top-down so each object is named after the first key where
 * it appears, and emits definitions bottom-up so dependencies come first.
 */
function assignNames(draft: Draft, rootName: string): { root: TypeNode; definitions: ObjectType[] } {
  const registry = new NameRegistry();
  registry.claim(rootName);
  const bySignature = new Map<string, string>();
  const definitions: ObjectType[] = [];

  const visit = (node: Draft, parent: string | undefined, isRoot: boolean): TypeNode => {
    switch (node.kind) {
      case 'object': {
        const existing = bySignature.get(node.signature);
        if (existing) return { kind: 'ref', name: existing };
        // When the root is a union (say `object | null`) the root name goes to the alias.
        const hint = node.hint === rootName ? `${rootName}Object` : node.hint;
        const name = isRoot ? rootName : registry.claim(hint, parent);
        bySignature.set(node.signature, name);
        const fields: Field[] = node.fields.map((f) => ({
          key: f.key,
          optional: f.optional,
          type: visit(f.type, name, false),
        }));
        definitions.push({ name, fields });
        return { kind: 'ref', name };
      }
      case 'array':
        return { kind: 'array', items: visit(node.items, parent, false) };
      case 'union':
        return { kind: 'union', variants: node.variants.map((v) => visit(v, parent, false)) };
      default:
        return node;
    }
  };

  return { root: visit(draft, undefined, true), definitions };
}
