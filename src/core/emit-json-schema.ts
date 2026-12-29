import type { Model, ObjectType, TypeNode } from './model.ts';

export type JsonSchema = { [keyword: string]: unknown };

export const JSON_SCHEMA_DIALECT = 'https://json-schema.org/draft/2020-12/schema';

/** Emits a JSON Schema (draft 2020-12). Named types other than the root live in `$defs`. */
export function toJsonSchema(model: Model): JsonSchema {
  const defs: Record<string, JsonSchema> = {};
  let rootDefinition: ObjectType | undefined;
  for (const def of model.definitions) {
    if (def.name === model.rootName) rootDefinition = def;
    else defs[def.name] = objectSchema(def);
  }

  const rootIsDefinition = model.root.kind === 'ref' && model.root.name === model.rootName;
  const body = rootIsDefinition && rootDefinition ? objectSchema(rootDefinition) : nodeSchema(model.root);
  return {
    $schema: JSON_SCHEMA_DIALECT,
    title: model.rootName,
    ...body,
    ...(Object.keys(defs).length > 0 ? { $defs: defs } : {}),
  };
}

function objectSchema(def: ObjectType): JsonSchema {
  // `fromEntries` defines own properties, so a `__proto__` key survives.
  const properties = Object.fromEntries(def.fields.map((field) => [field.key, nodeSchema(field.type)]));
  const required = def.fields.filter((field) => !field.optional).map((field) => field.key);
  return { type: 'object', properties, ...(required.length > 0 ? { required } : {}) };
}

function nodeSchema(node: TypeNode): JsonSchema {
  switch (node.kind) {
    case 'unknown':
      return {};
    case 'null':
    case 'boolean':
    case 'integer':
    case 'number':
      return { type: node.kind };
    case 'string':
      return node.format ? { type: 'string', format: node.format } : { type: 'string' };
    case 'enum':
      return { type: 'string', enum: [...node.values] };
    case 'literal':
      return { type: typeof node.value, const: node.value };
    case 'record':
      return { type: 'object' };
    case 'ref':
      return { $ref: `#/$defs/${node.name}` };
    case 'array':
      return { type: 'array', items: nodeSchema(node.items) };
    case 'union':
      return node.discriminator === undefined
        ? unionSchema(node.variants.map(nodeSchema))
        : { oneOf: node.variants.map(nodeSchema) };
  }
}

/**
 * Collapses `{type: a} | {type: b, ...}` into `{type: [a, b], ...}` when the
 * variants' other keywords cannot interfere (each applies to one type only);
 * otherwise falls back to `anyOf`.
 */
function unionSchema(variants: readonly JsonSchema[]): JsonSchema {
  // `enum` constrains every type, so it only combines with `null`.
  const others = variants.filter((v) => !('enum' in v) && v.type !== 'null');
  if (others.length > 0 && others.length < variants.filter((v) => v.type !== 'null').length) {
    return { anyOf: variants };
  }
  const types: string[] = [];
  const merged: JsonSchema = {};
  for (const variant of variants) {
    const { type, ...rest } = variant;
    if (typeof type !== 'string' || types.includes(type)) return { anyOf: variants };
    for (const key of Object.keys(rest)) {
      if (key in merged) return { anyOf: variants };
    }
    types.push(type);
    Object.assign(merged, rest);
  }
  if (Array.isArray(merged.enum) && types.includes('null')) merged.enum = [...(merged.enum as unknown[]), null];
  return { type: types, ...merged };
}
