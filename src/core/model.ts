export type StringFormat = 'date-time' | 'date' | 'email' | 'uuid' | 'uri';

export type TypeNode =
  | { readonly kind: 'unknown' }
  | { readonly kind: 'null' }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'integer' }
  | { readonly kind: 'number' }
  | { readonly kind: 'string'; readonly format?: StringFormat; readonly offset?: boolean }
  | { readonly kind: 'enum'; readonly values: readonly string[] }
  | { readonly kind: 'literal'; readonly value: string | boolean }
  | { readonly kind: 'array'; readonly items: TypeNode }
  | { readonly kind: 'record' }
  | { readonly kind: 'ref'; readonly name: string }
  /** With a `discriminator`, every variant is a `ref` to an object with a literal at that key. */
  | { readonly kind: 'union'; readonly variants: readonly TypeNode[]; readonly discriminator?: string };

export interface Field {
  readonly key: string;
  readonly optional: boolean;
  readonly type: TypeNode;
}

export interface ObjectType {
  readonly name: string;
  readonly fields: readonly Field[];
}

/**
 * The result of inference. `definitions` is ordered so that every type appears
 * after the types it references, which is what emitters that declare values
 * (Zod) need. The root object, if any, is the last definition.
 */
export interface Model {
  readonly rootName: string;
  readonly root: TypeNode;
  readonly definitions: readonly ObjectType[];
  readonly sampleCount: number;
}

export interface InferOptions {
  /** Name of the top-level type. */
  readonly rootName: string;
  /** Turn small sets of repeated string literals into enums. */
  readonly detectEnums: boolean;
  /** Maximum number of distinct values for a string field to become an enum. */
  readonly enumThreshold: number;
  /** Split objects into one type per value of a tag such as `type`. */
  readonly detectUnions: boolean;
  /** Recognise ISO dates, emails, UUIDs and URLs. */
  readonly detectFormats: boolean;
}

export const defaultInferOptions: InferOptions = {
  rootName: 'Root',
  detectEnums: true,
  enumThreshold: 6,
  detectFormats: true,
  detectUnions: true,
};
