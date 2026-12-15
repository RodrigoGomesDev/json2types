# json2types

[![CI](https://github.com/RodrigoGomesDev/json2types/actions/workflows/ci.yml/badge.svg)](https://github.com/RodrigoGomesDev/json2types/actions/workflows/ci.yml)

Paste one or more JSON samples and get **TypeScript types**, **Zod schemas** and **JSON Schema**, live as you type, entirely in the browser.

Most JSON-to-types tools look at a single document and type exactly what they see. json2types merges every sample you give it, so fields missing from some samples become optional, `null` becomes `| null`, conflicting types become unions, and repeated objects get one shared, sensibly named type.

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
export interface Target {
  id: string;
  text: string;
}

export interface Event {
  ts: string;
  event: "page_view" | "click";
  session_id: string;
  referrer?: string | null;
  target?: Target;
  amount?: number;
}
```

Zod (formats become validators):

```ts
import { z } from "zod";

export const TargetSchema = z.object({
  id: z.string(),
  text: z.string(),
});

export const EventSchema = z.object({
  ts: z.iso.datetime(),
  event: z.enum(["page_view", "click"]),
  session_id: z.uuid(),
  referrer: z.url().nullable().optional(),
  target: TargetSchema.optional(),
  amount: z.number().optional(),
});

export type Target = z.infer<typeof TargetSchema>;
export type Event = z.infer<typeof EventSchema>;
```

The JSON Schema tab emits the same model as draft 2020-12, with named types under `$defs`.

## Features

- **Multiple samples**: a single object, a top-level array of objects (each element is a sample), NDJSON, or several concatenated documents.
- **Merging**: fields absent from some samples are optional; `null` adds `| null`; conflicting types become unions; arrays of differently shaped objects merge into one element type; empty arrays stay `unknown[]` until an element is seen.
- **String formats**: ISO date-time, date, email, UUID and URL become `z.iso.datetime()`, `z.iso.date()`, `z.email()`, `z.uuid()`, `z.url()` and JSON Schema `format`. Detection patterns mirror Zod's, so detected values pass the emitted validators.
- **Enums**: a small set of repeated, code-like values (`"paid" | "pending"`) becomes a literal union or `z.enum`. The threshold is configurable.
- **Integers**: whole numbers emit `z.number().int()` and `"type": "integer"`.
- **Named types**: nested objects are named after their key (`shipping_address` becomes `ShippingAddress`, `items` becomes `Item`). Structurally identical objects share one type, and name collisions are resolved with the parent name (`CartItem`).
- **Safe keys**: keys that are not valid identifiers are quoted.
- **Validate tab**: builds a real Zod schema from the inferred model at runtime (no `eval` of generated code), checks every sample, shows issues with paths, and lets you try other payloads.
- **Friendly errors**: invalid JSON is reported with line, column, a plain-language reason and a caret under the offending character.

## How it works

```
 text ──► parseSamples ──► samples ──► shapeOf ──► join ──► Shape ──► toDraft ──► assignNames ──► Model
                                       (per sample) (lattice)                (dedupe + naming)      │
                                                                                                    ├─► toTypeScript
                                                                                                    ├─► toZod
                                                                                                    ├─► toJsonSchema
                                                                                                    └─► buildZodSchema (runtime)
```

1. **Parse.** A small scanner walks the input to find document boundaries and report precise syntax errors; each document is then decoded with `JSON.parse`.
2. **Shape lattice.** Every value becomes a `Shape`: counters for null, boolean, integer and float, plus optional slots for strings (distinct values, detected formats), arrays (joined element shape) and objects (a shape per key, with how many objects carried it). Each slot is a small lattice and `join` merges two shapes slot by slot. Join is associative and commutative up to key order, so the result does not depend on how samples are grouped or ordered.
3. **Decide.** The joined shape becomes a draft type: a field is optional when its count is lower than its parent's object count, a type is nullable when nulls were seen, several populated slots form a union, a string slot becomes a format, an enum, or `string`.
4. **Name.** Objects get a structural signature (field names, optionality and types, order-insensitive). A top-down walk names each new signature after the key where it first appears, reusing the name for identical signatures. Definitions are listed bottom-up, so every type comes after the types it references, which Zod requires.
5. **Emit.** The `Model` is a plain, serialisable description that each emitter renders independently.

The core lives in `src/core` and has no DOM or React dependencies:

```ts
import { infer, toTypeScript, toZod, toJsonSchema, buildZodSchema } from './src/core';

const model = infer(samples, { rootName: 'Order', detectEnums: true, enumThreshold: 6, detectFormats: true });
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

The suite has 150 tests. Besides unit tests for the parser, format detection, naming, the shape lattice, inference rules and exact emitter output, it checks the generated code end to end:

- generated TypeScript is compiled with the TypeScript compiler API, together with assignments of every sample, under each declaration style (including `exactOptionalPropertyTypes`), and must produce zero diagnostics; a contradicting sample must fail;
- generated Zod code is type-checked against the real `zod` package, its inferred types are checked to be mutually assignable with the TypeScript output, and the code is transpiled and executed to validate the samples;
- generated JSON Schema is compiled with Ajv (draft 2020-12, strict mode, formats) and validates the samples;
- every bundled example goes through the same checks.

## Limitations and next steps

- Heuristics are heuristics: a field whose samples happen to repeat a couple of short codes can become an enum. Raise the threshold or turn enum detection off.
- Objects at the same position are always merged into one type. Discriminated unions (for example, events whose shape depends on `event`) are not detected yet; that is the most valuable next step.
- Record-like objects (dynamic keys such as IDs) are typed as objects with fixed keys rather than `Record<string, T>`.
- Number formats (int32/int64, ranges) and string patterns are not inferred.
- Recursive structures are not detected; each nesting level gets its own type.
- Large inputs (several MB) are processed on the main thread; moving inference to a Web Worker would keep typing smooth.

## License

[MIT](LICENSE) © 2026 Rodrigo Gomes
