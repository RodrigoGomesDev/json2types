const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Whether `key` can be written as an unquoted property name. */
export function isIdentifier(key: string): boolean {
  return IDENTIFIER.test(key);
}

export function propertyKey(key: string): string {
  return isIdentifier(key) ? key : JSON.stringify(key);
}

export function toPascalCase(raw: string): string {
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const name = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
  if (name === '') return 'Type';
  return /^\d/.test(name) ? `T${name}` : name;
}

const IRREGULAR: Record<string, string> = {
  children: 'child',
  people: 'person',
  men: 'man',
  women: 'woman',
  mice: 'mouse',
  geese: 'goose',
  feet: 'foot',
  teeth: 'tooth',
  criteria: 'criterion',
  indices: 'index',
  matrices: 'matrix',
  vertices: 'vertex',
  analyses: 'analysis',
};

const NOT_PLURAL = /(ss|us|is|news|series|species)$/i;

/**
 * Best-effort English singular of the last word of `word`, or `undefined` when
 * it does not look plural (`status`, `data`). Case of the input is preserved.
 */
export function singularize(word: string): string | undefined {
  const match = /([A-Z]?[a-z]+)$/.exec(word) ?? /([A-Za-z]+)$/.exec(word);
  if (!match?.[1]) return undefined;
  const last = match[1];
  const head = word.slice(0, word.length - last.length);
  const lower = last.toLowerCase();

  const keepCase = (singular: string): string =>
    head + (last.charAt(0) === last.charAt(0).toUpperCase() ? singular.charAt(0).toUpperCase() + singular.slice(1) : singular);

  const irregular = IRREGULAR[lower];
  if (irregular) return keepCase(irregular);
  if (NOT_PLURAL.test(lower) || lower.length < 3) return undefined;
  if (lower.endsWith('ies') && lower.length > 4) return keepCase(lower.slice(0, -3) + 'y');
  if (/(sses|[^aeiou]uses|xes|ches|shes|zzes)$/.test(lower)) return keepCase(lower.slice(0, -2));
  if (lower.endsWith('s')) return keepCase(lower.slice(0, -1));
  return undefined;
}

/** Type name for the elements of an array stored under `key`. */
export function itemName(key: string): string {
  const singular = singularize(key);
  return singular ? toPascalCase(singular) : `${toPascalCase(key)}Item`;
}

// Names that would shadow globals in generated TypeScript or Zod modules.
const RESERVED = new Set([
  'Array', 'Boolean', 'Date', 'Error', 'Function', 'Map', 'Number', 'Object', 'Promise',
  'Record', 'RegExp', 'Set', 'String', 'Symbol', 'Partial', 'Required', 'Readonly', 'Pick', 'Omit',
]);

/**
 * Hands out unique type names. When the preferred name is taken it tries the
 * parent-qualified name (`OrderItem`), then numeric suffixes (`Item2`).
 */
export class NameRegistry {
  private readonly used = new Set<string>();

  claim(preferred: string, parent?: string): string {
    const candidates = [preferred];
    if (parent && !preferred.startsWith(parent)) candidates.push(parent + preferred);
    for (const candidate of candidates) {
      if (this.isFree(candidate)) return this.take(candidate);
    }
    const base = candidates[candidates.length - 1] ?? preferred;
    for (let n = 2; ; n++) {
      if (this.isFree(`${base}${n}`)) return this.take(`${base}${n}`);
    }
  }

  private isFree(name: string): boolean {
    return !this.used.has(name) && !RESERVED.has(name);
  }

  private take(name: string): string {
    this.used.add(name);
    return name;
  }
}
