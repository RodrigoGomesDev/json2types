import type { Model, TypeNode } from './model.ts';
import { propertyKey } from './naming.ts';
import { splitNullable } from './nullable.ts';

export interface ZodOptions {
  readonly exportKeyword: boolean;
  /** Also emit `type X = z.infer<typeof XSchema>` for every schema. */
  readonly inferredTypes: boolean;
}

export const defaultZodOptions: ZodOptions = { exportKeyword: true, inferredTypes: true };

export const schemaName = (typeName: string): string => `${typeName}Schema`;

export function toZod(model: Model, options: Partial<ZodOptions> = {}): string {
  const opts: ZodOptions = { ...defaultZodOptions, ...options };
  const prefix = opts.exportKeyword ? 'export ' : '';
  const blocks = ['import { z } from "zod";'];
  const typeNames: string[] = [];

  for (const def of model.definitions) {
    const lines = def.fields.map((field) => {
      const schema = renderSchema(field.type) + (field.optional ? '.optional()' : '');
      return `  ${propertyKey(field.key)}: ${schema},`;
    });
    blocks.push(`${prefix}const ${schemaName(def.name)} = z.object({\n${lines.join('\n')}\n});`);
    typeNames.push(def.name);
  }

  const rootIsDefinition = model.root.kind === 'ref' && model.root.name === model.rootName;
  if (!rootIsDefinition) {
    blocks.push(`${prefix}const ${schemaName(model.rootName)} = ${renderSchema(model.root)};`);
    typeNames.push(model.rootName);
  }

  if (opts.inferredTypes) {
    blocks.push(typeNames.map((name) => `${prefix}type ${name} = z.infer<typeof ${schemaName(name)}>;`).join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

export function renderSchema(node: TypeNode): string {
  const { inner, nullable } = splitNullable(node);
  const base = renderNonNull(inner);
  return nullable ? `${base}.nullable()` : base;
}

function renderNonNull(node: TypeNode): string {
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
    case 'record':
      return 'z.record(z.string(), z.unknown())';
    case 'ref':
      return schemaName(node.name);
    case 'array':
      return `z.array(${renderSchema(node.items)})`;
    case 'union':
      return `z.union([${node.variants.map(renderSchema).join(', ')}])`;
  }
}
