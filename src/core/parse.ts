export class JsonSyntaxError extends Error {
  readonly offset: number;
  readonly line: number;
  readonly column: number;

  constructor(message: string, text: string, offset: number) {
    const { line, column } = positionAt(text, offset);
    super(`${message} (line ${line}, column ${column})`);
    this.name = 'JsonSyntaxError';
    this.offset = offset;
    this.line = line;
    this.column = column;
  }

  get reason(): string {
    return this.message.replace(/ \(line \d+, column \d+\)$/, '');
  }
}

export type InputKind = 'object' | 'array' | 'documents' | 'value';

export interface ParsedInput {
  /** Each value that inference treats as one sample of the root type. */
  readonly samples: readonly unknown[];
  /**
   * `array` when a top-level array of objects was split into samples,
   * `documents` for NDJSON or several concatenated documents.
   */
  readonly kind: InputKind;
}

export function positionAt(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: end - lineStart + 1 };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parses one JSON document, several whitespace-separated documents (NDJSON),
 * or a top-level array of objects. Values are produced by `JSON.parse`; the
 * scanner below exists only to find document boundaries and to report
 * precise, engine-independent error positions.
 */
export function parseSamples(text: string): ParsedInput {
  const scanner = new Scanner(text);
  scanner.skipWhitespace();
  if (scanner.atEnd()) throw new JsonSyntaxError('Input is empty', text, 0);

  const documents: unknown[] = [];
  while (!scanner.atEnd()) {
    const start = scanner.pos;
    scanner.value();
    documents.push(JSON.parse(text.slice(start, scanner.pos)));
    scanner.skipWhitespace();
  }

  if (documents.length > 1) return { samples: documents, kind: 'documents' };
  const [only] = documents;
  if (Array.isArray(only) && only.length > 0 && only.every(isPlainObject)) {
    return { samples: only, kind: 'array' };
  }
  return { samples: documents, kind: isPlainObject(only) ? 'object' : 'value' };
}

const describe = (ch: string | undefined): string =>
  ch === undefined ? 'end of input' : `'${ch === '\n' ? '\\n' : ch}'`;

/** Deeper documents would overflow the stack during inference. */
const MAX_DEPTH = 256;

class Scanner {
  pos = 0;
  private depth = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  atEnd(): boolean {
    return this.pos >= this.text.length;
  }

  private peek(): string | undefined {
    return this.text[this.pos];
  }

  private token(): string | undefined {
    return /^\w+/.exec(this.text.slice(this.pos, this.pos + 40))?.[0] ?? this.peek();
  }

  private fail(message: string, at = this.pos): never {
    throw new JsonSyntaxError(message, this.text, at);
  }

  skipWhitespace(): void {
    while (!this.atEnd()) {
      const ch = this.peek();
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') this.pos++;
      else break;
    }
  }

  value(): void {
    this.skipWhitespace();
    const ch = this.peek();
    switch (ch) {
      case '{':
      case '[':
        if (++this.depth > MAX_DEPTH) this.fail(`Values are nested deeper than ${MAX_DEPTH} levels`);
        if (ch === '{') this.object();
        else this.array();
        this.depth--;
        return;
      case '"':
        this.string();
        return;
      case 't':
        this.literal('true');
        return;
      case 'f':
        this.literal('false');
        return;
      case 'n':
        this.literal('null');
        return;
      default:
        if (ch === '-' || (ch !== undefined && ch >= '0' && ch <= '9')) {
          this.number();
          return;
        }
        if (ch === "'") this.fail('Strings must use double quotes');
        this.fail(`Unexpected ${describe(this.token())}, expected a JSON value`);
    }
  }

  private object(): void {
    this.pos++;
    this.skipWhitespace();
    if (this.peek() === '}') {
      this.pos++;
      return;
    }
    for (;;) {
      this.skipWhitespace();
      const ch = this.peek();
      if (ch === '}') this.fail('Trailing comma before \'}\'');
      if (ch !== '"') {
        this.fail(
          ch === "'" ? 'Property names must use double quotes' : `Expected a property name, found ${describe(ch)}`,
        );
      }
      this.string();
      this.skipWhitespace();
      if (this.peek() !== ':') this.fail(`Expected ':' after property name, found ${describe(this.peek())}`);
      this.pos++;
      this.value();
      this.skipWhitespace();
      const next = this.peek();
      if (next === ',') {
        this.pos++;
        continue;
      }
      if (next === '}') {
        this.pos++;
        return;
      }
      this.fail(`Expected ',' or '}' after property value, found ${describe(next)}`);
    }
  }

  private array(): void {
    this.pos++;
    this.skipWhitespace();
    if (this.peek() === ']') {
      this.pos++;
      return;
    }
    for (;;) {
      this.skipWhitespace();
      if (this.peek() === ']') this.fail('Trailing comma before \']\'');
      this.value();
      this.skipWhitespace();
      const next = this.peek();
      if (next === ',') {
        this.pos++;
        continue;
      }
      if (next === ']') {
        this.pos++;
        return;
      }
      this.fail(`Expected ',' or ']' after array element, found ${describe(next)}`);
    }
  }

  private string(): void {
    const start = this.pos;
    this.pos++;
    for (;;) {
      const ch = this.peek();
      if (ch === undefined || ch === '\n') this.fail('Unterminated string', start);
      if (ch === '"') {
        this.pos++;
        return;
      }
      if (ch === '\\') {
        const esc = this.text[this.pos + 1];
        if (esc === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(this.text.slice(this.pos + 2, this.pos + 6))) {
            this.fail('Invalid unicode escape');
          }
          this.pos += 6;
          continue;
        }
        if (esc === undefined || !'"\\/bfnrt'.includes(esc)) this.fail(`Invalid escape sequence '\\${esc ?? ''}'`);
        this.pos += 2;
        continue;
      }
      if (ch < ' ') this.fail('Control characters must be escaped inside strings');
      this.pos++;
    }
  }

  private number(): void {
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.pos));
    if (!match) this.fail('Invalid number');
    if (!Number.isFinite(Number(match[0]))) this.fail('Number is out of range');
    this.pos += match[0].length;
    const next = this.peek();
    if (next !== undefined && /[\w.]/.test(next)) this.fail('Invalid number');
  }

  private literal(word: 'true' | 'false' | 'null'): void {
    if (this.text.startsWith(word, this.pos)) {
      this.pos += word.length;
      const next = this.peek();
      if (next === undefined || !/\w/.test(next)) return;
    }
    this.fail(`Unexpected ${describe(this.token())}, expected a JSON value`);
  }
}
