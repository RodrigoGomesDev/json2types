# json2types

[![CI](https://github.com/RodrigoGomesDev/json2types/actions/workflows/ci.yml/badge.svg)](https://github.com/RodrigoGomesDev/json2types/actions/workflows/ci.yml)

Paste one or more JSON samples and get **TypeScript types**, **Zod schemas** and **JSON Schema**, live as you type, entirely in the browser.

Most JSON-to-types tools look at a single document and type exactly what they see. json2types merges every sample you give it, so fields missing from some samples become optional, `null` becomes `| null`, conflicting types become unions, tagged objects become discriminated unions, and repeated objects get one shared, sensibly named type.

**Live demo:** https://rodrigogomesdev.github.io/json2types/

![json2types with the e-commerce orders example loaded](docs/screenshot.png)

## Before / after

Three NDJSON lines from an event log:

```json
{"ts":"2026-12-15T10:00:01Z","event":"page_view","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","referrer":"https://www.google.com/"}
{"ts":"2026-12-15T10:00:07Z","event":"click","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","target":{"id":"cta-pro","text":"Start trial"}}
{"ts":"2026-12-15T10:02:44Z","event":"page_view","session_id":"8e7d6c5b-4a3f-4e2d-8c1b-0a9f8e7d6c5b","referrer":null,"amount":49.9}
```

TypeScript:

```ts
export interface PageViewEvent {
  ts: string;
  event: "page_view";
  session_id: string;
  referrer: string | null;
  amount?: number;
}

export interface Target {
  id: string;
  text: string;
}

export interface ClickEvent {
  ts: string;
  event: "click";
  session_id: string;
  target: Target;
}

export type Event = PageViewEvent | ClickEvent;
```

Zod (formats become validators):

```ts
import { z } from "zod";

export const PageViewEventSchema = z.object({
  ts: z.iso.datetime(),
  event: z.literal("page_view"),
  session_id: z.uuid(),
  referrer: z.url().nullable(),
  amount: z.number().optional(),
});

export const TargetSchema = z.object({
  id: z.string(),
  text: z.string(),
});

export const ClickEventSchema = z.object({
  ts: z.iso.datetime(),
  event: z.literal("click"),
  session_id: z.uuid(),
  target: TargetSchema,
});

export const EventSchema = z.discriminatedUnion("event", [PageViewEventSchema, ClickEventSchema]);

export type PageViewEvent = z.infer<typeof PageViewEventSchema>;
export type Target = z.infer<typeof TargetSchema>;
export type ClickEvent = z.infer<typeof ClickEventSchema>;
export type Event = z.infer<typeof EventSchema>;
```

The JSON Schema tab emits the same model as draft 2020-12, with named types under `$defs`.

## Features

- **Multiple samples**: a single object, a top-level array of objects (each element is a sample), NDJSON, or several concatenated documents.
- **Merging**: fields absent from some samples are optional; `null` adds `| null`; conflicting types become unions; arrays of differently shaped objects merge into one element type; empty arrays stay `unknown[]` until an element is seen.
- **Discriminated unions**: objects told apart by a tag (`type`, `kind`, `event`, `action`, `op`, `ok`, `success`, `__typename`) become one named type per value (`ClickEvent`), `z.discriminatedUnion` and `oneOf`. A tag needs at least one variant with a field of its own; any other key needs two such variants and a repeated value.
- **String formats**: ISO date-time, date, email, UUID and URL become `z.iso.datetime()`, `z.iso.date()`, `z.email()`, `z.uuid()`, `z.url()` and JSON Schema `format`. A value is only classified when it passes both the emitted Zod validator and the JSON Schema `format`; anything else stays `string`.
- **Enums**: a small set of repeated, code-like values (`"paid" | "pending"`) becomes a literal union or `z.enum`. The threshold is configurable.
- **Integers**: safe integers emit `z.number().int()` and `"type": "integer"`; larger ones stay `number`.
- **Named types**: nested objects are named after their key (`shipping_address` becomes `ShippingAddress`, `items` becomes `Item`). Structurally identical objects share one type, and name collisions are resolved with the parent name (`CartItem`).
- **Safe keys**: keys that are not valid identifiers are quoted. Keys inherited from `Object.prototype` (`constructor`, `toString`) and `__proto__` are handled in every output.
- **Validate tab**: builds a real Zod schema from the inferred model at runtime (no `eval` of generated code), checks every sample, shows issues with paths, and lets you try other payloads.
- **Friendly errors**: invalid JSON is reported with line, column, a plain-language reason and a caret under the offending character.

## How it works

```
 text ──► parseSamples ──► samples ──► inferShape ──► Shape ──► toDraft ──► assignNames ──► Model
                                                                (dedupe + naming)             │
                                                                                              ├─► toTypeScript
                                                                                              ├─► toZod
                                                                                              ├─► toJsonSchema
                                                                                              └─► buildZodSchema (runtime)
```

1. **Parse.** A small scanner walks the input to find document boundaries and report precise syntax errors; each document is then decoded with `JSON.parse`.
2. **Shape.** All values at one position are summarised into a `Shape`: counters for null, boolean, integer and float, plus optional slots for strings (distinct values, detected formats), arrays (joined element shape) and objects (a shape per key, with how many objects carried it). One pass collects the children of every array and object before descending, so the cost is linear in the input, and sample order only affects the order in which keys and values are listed.
3. **Decide.** The joined shape becomes a draft type: a field is optional when its count is lower than its parent's object count, a type is nullable when nulls were seen, several populated slots form a union, a string slot becomes a format, an enum, or `string`, and objects with a discriminator are regrouped by tag value.
4. **Name.** Objects get a structural signature (field names, optionality and types, order-insensitive). A top-down walk names each new signature after the key where it first appears, reusing the name for identical signatures. Definitions are listed bottom-up, so every type comes after the types it references, which Zod requires.
5. **Emit.** The `Model` is a plain, serialisable description that each emitter renders independently.

The core lives in `src/core` and has no DOM or React dependencies:

```ts
import { infer, toTypeScript, toZod, toJsonSchema, buildZodSchema } from './src/core';

const model = infer(samples, { rootName: 'Order', detectEnums: true, enumThreshold: 6, detectFormats: true, detectUnions: true });
toTypeScript(model, { declaration: 'interface', optionalStyle: 'optional', readonly: false, exportKeyword: true });
toZod(model, { exportKeyword: true, inferredTypes: true });
toJsonSchema(model); // plain object, draft 2020-12
```

## Options

| Option | Effect |
| --- | --- |
| Root type name | Name of the top-level type, normalised to PascalCase. |
| Declarations | `interface X {}` or `type X = {}`. |
| Optional fields | `a?: T`, or `a?: T \| undefined` for projects that enable `exactOptionalPropertyTypes`. |
| Enum threshold | Maximum number of distinct values for a string field to become an enum (2 to 20). |
| Detect enums | Turn enum detection on or off. |
| Detect formats | Turn date, email, UUID and URL detection on or off. |
| Detect unions | Turn discriminated union detection on or off. |
| readonly | Emit `readonly` members and `readonly T[]` arrays. |
| export | Prefix declarations with `export`. |

Options are remembered in `localStorage`.

## Running locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:5173/json2types/
npm run build      # type-check and build to dist/
npm run preview    # serve the production build
```

## Testing

```bash
npm test           # Vitest
npm run lint       # ESLint (typescript-eslint, strict type-checked)
npm run typecheck  # tsc in build mode
```

The suite has 182 tests. Besides unit tests for the parser, format detection, naming, the shape lattice, inference rules and exact emitter output, it checks the generated code end to end:

- generated TypeScript is compiled with the TypeScript compiler API, together with assignments of every sample, under each declaration style (including `exactOptionalPropertyTypes`), and must produce zero diagnostics; a contradicting sample must fail;
- generated Zod code is type-checked against the real `zod` package, its inferred types are checked to be mutually assignable with the TypeScript output, and the code is transpiled and executed to validate the samples;
- generated JSON Schema is compiled with Ajv (draft 2020-12, strict mode, formats) and validates the samples;
- every bundled example goes through the same checks;
- regression inputs (inherited and `__proto__` keys, unsafe integers, impossible dates, non-ASCII keys and URLs, tagged objects) must compile and be accepted by all three outputs.

## Limitations and next steps

- Heuristics are heuristics: a field whose samples happen to repeat a couple of short codes can become an enum. Raise the threshold or turn enum detection off.
- Untagged objects at the same position are merged into one type; variants are only split on a single tag key.
- Zod does not check a `__proto__` key, and a discriminated union whose variants have inherited keys falls back to `z.union`.
- Inputs nested deeper than 256 levels are rejected.
- Record-like objects (dynamic keys such as IDs) are typed as objects with fixed keys rather than `Record<string, T>`.
- Number formats (int32/int64, ranges) and string patterns are not inferred.
- Recursive structures are not detected; each nesting level gets its own type.
- Large inputs (several MB) are processed on the main thread; moving inference to a Web Worker would keep typing smooth.

## License

[MIT](LICENSE) © 2026 Rodrigo Gomes
