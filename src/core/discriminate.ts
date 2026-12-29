/** Keys that conventionally say which variant of a union an object is. */
const TAG_KEYS = new Set(['type', 'kind', 'event', 'action', 'op', 'ok', 'success', '__typename']);

const MAX_VARIANTS = 16;
const MAX_TAG_LENGTH = 40;
const CODE = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;

export type Tag = string | boolean;
type Members = readonly Readonly<Record<string, unknown>>[];

export interface Discrimination {
  readonly key: string;
  /** Objects per tag value, in first-seen order. */
  readonly groups: ReadonlyMap<Tag, Members>;
}

/**
 * Finds a key whose value tells the shape of an object apart. It has to be in
 * every object with a few code-like (or boolean) values, and the variants need
 * fields of their own: one variant is enough for a conventional tag such as
 * `type`; any other key needs two, and a repeated value, so that a `status`
 * with one extra field or a column of distinct ids is not split.
 */
export function findDiscriminator(members: Members): Discrimination | undefined {
  const [first] = members;
  if (!first) return undefined;
  let best: (Discrimination & { score: number }) | undefined;

  for (const key of Object.keys(first)) {
    // Zod cannot discriminate on keys that collide with object internals.
    if (key in Object.prototype) continue;
    const groups = groupBy(members, key);
    if (!groups) continue;
    const conventional = TAG_KEYS.has(key);
    const owners = variantsWithOwnFields([...groups.values()]);
    const enough = conventional ? owners >= 1 : owners >= 2 && groups.size < members.length;
    if (!enough) continue;
    const score = (conventional ? MAX_VARIANTS + 1 : 0) + owners;
    if (!best || score > best.score) best = { key, groups, score };
  }
  return best;
}

function groupBy(members: Members, key: string): Map<Tag, Members> | undefined {
  const groups = new Map<Tag, Members[number][]>();
  let kind: string | undefined;
  for (const member of members) {
    if (!Object.hasOwn(member, key)) return undefined;
    const value = member[key];
    if (typeof value === 'string') {
      if (value.length > MAX_TAG_LENGTH || !CODE.test(value)) return undefined;
    } else if (typeof value !== 'boolean') return undefined;
    kind ??= typeof value;
    if (typeof value !== kind) return undefined;
    const group = groups.get(value);
    if (group) group.push(member);
    else if (groups.size === MAX_VARIANTS) return undefined;
    else groups.set(value, [member]);
  }
  return groups.size > 1 ? groups : undefined;
}

/** How many groups have a key that all of their objects carry and no other group uses. */
function variantsWithOwnFields(groups: readonly Members[]): number {
  const seenIn = new Map<string, number>();
  const counts = groups.map((group) => {
    const keys = new Map<string, number>();
    for (const member of group) for (const key of Object.keys(member)) keys.set(key, (keys.get(key) ?? 0) + 1);
    for (const key of keys.keys()) seenIn.set(key, (seenIn.get(key) ?? 0) + 1);
    return { keys, size: group.length };
  });
  return counts.filter(({ keys, size }) => [...keys].some(([key, n]) => n === size && seenIn.get(key) === 1)).length;
}
