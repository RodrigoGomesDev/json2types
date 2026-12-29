import { z } from 'zod';
import { canDiscriminate, needsOwnKeys } from './emit-zod.ts';
import type { Model, TypeNode } from './model.ts';
import { splitNullable } from './nullable.ts';

/**
 * Builds a live Zod schema from the model, mirroring `toZod` construct for
 * construct, so the app can validate samples without evaluating source code.
 */
export function buildZodSchema(model: Model): z.ZodType {
  const named = new Map<string, z.ZodType>();
  const wrapped = new Set(model.definitions.filter(needsOwnKeys).map((def) => def.name));
  const build = (node: TypeNode): z.ZodType => {
    const { inner, nullable } = splitNullable(node);
    const base = buildNonNull(inner, build, named, wrapped);
    return nullable ? base.nullable() : base;
  };

  for (const def of model.definitions) {
    // `fromEntries` defines own properties, so a `__proto__` key survives.
    const object = z.object(
      Object.fromEntries(
        def.fields.map((field) => {
          const schema = build(field.type);
          return [field.key, field.optional ? schema.optional() : schema];
        }),
      ),
    );
    named.set(def.name, wrapped.has(def.name) ? z.preprocess(ownKeys, object) : object);
  }
  return build(model.root);
}

const ownKeys = (value: unknown): unknown =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.assign(Object.create(null) as object, value)
    : value;

function buildNonNull(
  node: TypeNode,
  build: (node: TypeNode) => z.ZodType,
  named: ReadonlyMap<string, z.ZodType>,
  wrapped: ReadonlySet<string>,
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
    case 'literal':
      return z.literal(node.value);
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
      if (node.discriminator !== undefined && canDiscriminate(node, wrapped)) {
        // Every variant of a discriminated union is a plain object schema.
        return z.discriminatedUnion(node.discriminator, [a, b, ...rest] as unknown as [z.ZodObject, ...z.ZodObject[]]);
      }
      return z.union([a, b, ...rest]);
    }
  }
}
