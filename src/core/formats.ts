import type { StringFormat } from './model.ts';

// A value classified as e.g. `uuid` must pass both the Zod schema and the JSON
// Schema `format` we emit for it, so each pattern is the stricter of the two.
const UUID =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DATE_TIME =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
const EMAIL =
  /^(?!\.)(?!.*\.\.)[A-Za-z0-9_'+\-.]*[A-Za-z0-9_+-]@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
// RFC 3986: ASCII only, `%` starts an escape, one `#`, brackets only around an IPv6 host.
const URI_CHAR = "(?:[A-Za-z0-9\\-._~!$&'()*+,;=:@]|%[0-9A-Fa-f]{2})";
const HTTP_URL = new RegExp(
  `^https?://(?:${URI_CHAR}*@)?(?:\\[[0-9A-Fa-f:.]+\\]|(?:(?!@)${URI_CHAR})+)(?::\\d*)?` +
    `(?:/${URI_CHAR}*)*(?:\\?(?:${URI_CHAR}|[/?])*)?(?:#(?:${URI_CHAR}|[/?])*)?$`,
);

/** `Date` rolls `02-30` over into March, which is how an impossible day shows. */
function dayExists(value: string): boolean {
  const day = value.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
}

export interface FormatMatch {
  readonly format: StringFormat;
  /** For date-times: whether the value carries a numeric UTC offset instead of `Z`. */
  readonly offset: boolean;
}

export function detectFormat(value: string): FormatMatch | undefined {
  if (value.length > 2048) return undefined;
  if (UUID.test(value)) return { format: 'uuid', offset: false };
  if (DATE_TIME.test(value) && dayExists(value)) return { format: 'date-time', offset: !value.endsWith('Z') };
  if (DATE.test(value) && dayExists(value)) return { format: 'date', offset: false };
  if (EMAIL.test(value)) return { format: 'email', offset: false };
  if (HTTP_URL.test(value) && URL.canParse(value)) return { format: 'uri', offset: false };
  return undefined;
}
