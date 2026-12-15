import { z } from 'zod';
import type { Model, TypeNode } from './model.ts';
import { splitNullable } from './nullable.ts';

/**
 * Builds a live Zod schema from the model, mirroring `toZod` construct for
 * construct, so the app can validate samples without evaluating source code.
 */
export function buildZodSchema(model: Model): z.ZodType {
  const named = new Map<string, z.ZodType>();
  const build = (node: TypeNode): z.ZodType => {
    const { inner, nullable } = splitNullable(node);
    const base = buildNonNull(inner, build, named);
    return nullable ? base.nullable() : base;
  };

  for (const def of model.definitions) {
    const shape: Record<string, z.ZodType> = {};
    for (const field of def.fields) {
      const schema = build(field.type);
      shape[field.key] = field.optional ? schema.optional() : schema;
    }
    named.set(def.name, z.object(shape));
  }
  return build(model.root);
}

function buildNonNull(
  node: TypeNode,
  build: (node: TypeNode) => z.ZodType,
  named: ReadonlyMap<string, z.ZodType>,
): z.ZodType {
  switch (node.kind) {
    case 'unknown':
      return z.unknown();
    case 'null':
      return z.null();
    case 'boolean':
      return z.boolean();
    case 'integer':
      return z.number().int();
    case 'number':
      return z.number();
    case 'string':
      switch (node.format) {
        case 'date-time':
          return node.offset ? z.iso.datetime({ offset: true }) : z.iso.datetime();
        case 'date':
          return z.iso.date();
        case 'email':
          return z.email();
        case 'uuid':
          return z.uuid();
        case 'uri':
          return z.url();
        default:
          return z.string();
      }
    case 'enum': {
      const [first, ...rest] = node.values;
      if (first === undefined) return z.never();
      return rest.length === 0 ? z.literal(first) : z.enum([first, ...rest]);
    }
    case 'record':
      return z.record(z.string(), z.unknown());
    case 'ref': {
      const schema = named.get(node.name);
      if (!schema) throw new Error(`Unknown type reference: ${node.name}`);
      return schema;
    }
    case 'array':
      return z.array(build(node.items));
    case 'union': {
      const [a, b, ...rest] = node.variants.map(build);
      if (!a || !b) throw new Error('A union needs at least two variants');
      return z.union([a, b, ...rest]);
    }
  }
}
