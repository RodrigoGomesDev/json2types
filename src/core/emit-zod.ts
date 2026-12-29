import type { Model, ObjectType, TypeNode } from './model.ts';
import { isInheritedKey, propertyKey } from './naming.ts';
import { splitNullable } from './nullable.ts';

export interface ZodOptions {
  readonly exportKeyword: boolean;
  /** Also emit `type X = z.infer<typeof XSchema>` for every schema. */
  readonly inferredTypes: boolean;
}

export const defaultZodOptions: ZodOptions = { exportKeyword: true, inferredTypes: true };

export const schemaName = (typeName: string): string => `${typeName}Schema`;

/** Whether a missing optional key would read an inherited member instead of `undefined`. */
export const needsOwnKeys = (def: ObjectType): boolean =>
  def.fields.some((field) => field.optional && isInheritedKey(field.key));

const OWN_KEYS = `// Keys such as "constructor" are inherited by every object; validate own keys only.
const ownKeys = (value: unknown): unknown =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.assign(Object.create(null) as object, value)
    : value;`;

export const canDiscriminate = (
  union: Extract<TypeNode, { kind: 'union' }>,
  wrapped: ReadonlySet<string>,
): boolean => union.variants.every((v) => v.kind !== 'ref' || !wrapped.has(v.name));

// A plain or quoted `__proto__` in an object literal sets the prototype.
const schemaKey = (key: string): string => (key === '__proto__' ? '["__proto__"]' : propertyKey(key));

export function toZod(model: Model, options: Partial<ZodOptions> = {}): string {
  const opts: ZodOptions = { ...defaultZodOptions, ...options };
  const prefix = opts.exportKeyword ? 'export ' : '';
  const blocks = ['import { z } from "zod";'];
  const typeNames: string[] = [];
  const wrapped = new Set(model.definitions.filter(needsOwnKeys).map((def) => def.name));
  if (wrapped.size > 0) blocks.push(OWN_KEYS);

  for (const def of model.definitions) {
    const lines = def.fields.map((field) => {
      const schema = renderSchema(field.type, wrapped) + (field.optional ? '.optional()' : '');
      return `  ${schemaKey(field.key)}: ${schema},`;
    });
    const object = `z.object({\n${lines.join('\n')}\n})`;
    const schema = wrapped.has(def.name) ? `z.preprocess(ownKeys, ${object})` : object;
    blocks.push(`${prefix}const ${schemaName(def.name)} = ${schema};`);
    typeNames.push(def.name);
  }

  const rootIsDefinition = model.root.kind === 'ref' && model.root.name === model.rootName;
  if (!rootIsDefinition) {
    blocks.push(`${prefix}const ${schemaName(model.rootName)} = ${renderSchema(model.root, wrapped)};`);
    typeNames.push(model.rootName);
  }

  if (opts.inferredTypes) {
    blocks.push(typeNames.map((name) => `${prefix}type ${name} = z.infer<typeof ${schemaName(name)}>;`).join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

/**
 * `wrapped` names the schemas behind `z.preprocess`, which Zod cannot use as
 * options of a discriminated union.
 */
export function renderSchema(node: TypeNode, wrapped: ReadonlySet<string> = new Set()): string {
  const { inner, nullable } = splitNullable(node);
  const base = renderNonNull(inner, wrapped);
  return nullable ? `${base}.nullable()` : base;
}

function renderNonNull(node: TypeNode, wrapped: ReadonlySet<string>): string {
  switch (node.kind) {
    case 'unknown':
      return 'z.unknown()';
    case 'null':
      return 'z.null()';
    case 'boolean':
      return 'z.boolean()';
    case 'integer':
      return 'z.number().int()';
    case 'number':
      return 'z.number()';
    case 'string':
      switch (node.format) {
        case 'date-time':
          return node.offset ? 'z.iso.datetime({ offset: true })' : 'z.iso.datetime()';
        case 'date':
          return 'z.iso.date()';
        case 'email':
          return 'z.email()';
        case 'uuid':
          return 'z.uuid()';
        case 'uri':
          return 'z.url()';
        default:
          return 'z.string()';
      }
    case 'enum': {
      const literals = node.values.map((v) => JSON.stringify(v));
      return literals.length === 1 ? `z.literal(${literals.join('')})` : `z.enum([${literals.join(', ')}])`;
    }
    case 'literal':
      return `z.literal(${JSON.stringify(node.value)})`;
    case 'record':
      return 'z.record(z.string(), z.unknown())';
    case 'ref':
      return schemaName(node.name);
    case 'array':
      return `z.array(${renderSchema(node.items, wrapped)})`;
    case 'union': {
      const variants = node.variants.map((v) => renderSchema(v, wrapped)).join(', ');
      return node.discriminator !== undefined && canDiscriminate(node, wrapped)
        ? `z.discriminatedUnion(${JSON.stringify(node.discriminator)}, [${variants}])`
        : `z.union([${variants}])`;
    }
  }
}
