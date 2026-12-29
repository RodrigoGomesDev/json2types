import type { Model, ObjectType, TypeNode } from './model.ts';
import { isInheritedKey, propertyKey } from './naming.ts';

export interface TypeScriptOptions {
  /** Emit object types as `interface X {}` or `type X = {}`. */
  readonly declaration: 'interface' | 'type';
  /** `?:` alone, or `?: T | undefined` for projects using `exactOptionalPropertyTypes`. */
  readonly optionalStyle: 'optional' | 'optional-undefined';
  readonly readonly: boolean;
  readonly exportKeyword: boolean;
}

export const defaultTypeScriptOptions: TypeScriptOptions = {
  declaration: 'interface',
  optionalStyle: 'optional',
  readonly: false,
  exportKeyword: true,
};

export function toTypeScript(model: Model, options: Partial<TypeScriptOptions> = {}): string {
  const opts: TypeScriptOptions = { ...defaultTypeScriptOptions, ...options };
  const prefix = opts.exportKeyword ? 'export ' : '';
  const blocks = model.definitions.map((def) => renderDefinition(def, opts, prefix));

  const rootIsDefinition = model.root.kind === 'ref' && model.root.name === model.rootName;
  if (!rootIsDefinition) {
    blocks.push(`${prefix}type ${model.rootName} = ${renderType(model.root, opts)};`);
  }
  return blocks.join('\n\n') + '\n';
}

function renderDefinition(def: ObjectType, opts: TypeScriptOptions, prefix: string): string {
  const lines = def.fields.map((field) => {
    const modifier = opts.readonly ? 'readonly ' : '';
    const mark = field.optional ? '?' : '';
    let type = renderType(field.type, opts);
    // Without the inherited member, `{}` is not assignable to `{ toString?: number }`.
    if (field.optional && isInheritedKey(field.key)) type += ` | Object[${JSON.stringify(field.key)}]`;
    if (field.optional && opts.optionalStyle === 'optional-undefined') type += ' | undefined';
    return `  ${modifier}${propertyKey(field.key)}${mark}: ${type};`;
  });
  const body = `{\n${lines.join('\n')}\n}`;
  return opts.declaration === 'interface'
    ? `${prefix}interface ${def.name} ${body}`
    : `${prefix}type ${def.name} = ${body};`;
}

export function renderType(node: TypeNode, opts: Pick<TypeScriptOptions, 'readonly'>): string {
  switch (node.kind) {
    case 'unknown':
    case 'null':
    case 'boolean':
    case 'number':
    case 'string':
      return node.kind;
    case 'integer':
      return 'number';
    case 'enum':
      return node.values.map((v) => JSON.stringify(v)).join(' | ');
    case 'literal':
      return JSON.stringify(node.value);
    case 'record':
      return 'Record<string, unknown>';
    case 'ref':
      return node.name;
    case 'union':
      return node.variants.map((v) => renderType(v, opts)).join(' | ');
    case 'array': {
      const items = renderType(node.items, opts);
      const needsParens =
        node.items.kind === 'union' ||
        (node.items.kind === 'enum' && node.items.values.length > 1) ||
        (opts.readonly && node.items.kind === 'array');
      const element = needsParens ? `(${items})` : items;
      return opts.readonly ? `readonly ${element}[]` : `${element}[]`;
    }
  }
}
