export type TokenType = 'keyword' | 'string' | 'number' | 'comment' | 'type' | 'property' | 'function' | 'punctuation' | 'plain';

export interface Token {
  readonly type: TokenType;
  readonly text: string;
}

const KEYWORDS = new Set([
  'export', 'import', 'from', 'interface', 'type', 'const', 'readonly', 'typeof',
  'true', 'false', 'null', 'undefined', 'unknown', 'string', 'number', 'boolean',
]);

// Order matters: comments and strings must win over everything they contain.
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([\p{ID_Start}_$][\p{ID_Continue}$]*)|([{}[\]();:,.<>|=?])|(\s+|.)/guy;

/**
 * A deliberately small highlighter for the three output languages (TS, Zod
 * code and JSON). It only needs to look right for code this app generates.
 */
export function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN.exec(code)) !== null) {
    const [text, comment, str, num, word, punct] = match;
    const rest = code.slice(TOKEN.lastIndex);
    let type: TokenType = 'plain';
    if (comment) type = 'comment';
    else if (str) type = /^\s*:/.test(rest) ? 'property' : 'string';
    else if (num) type = 'number';
    else if (word) {
      if (/^\??\s*:/.test(rest) && !KEYWORDS.has(word)) type = 'property';
      else if (KEYWORDS.has(word)) type = 'keyword';
      else if (/^\s*\(/.test(rest)) type = 'function';
      else if (/^\p{Lu}/u.test(word)) type = 'type';
    } else if (punct) type = 'punctuation';

    const last = tokens[tokens.length - 1];
    if (last?.type === type && (type === 'plain' || type === 'punctuation')) {
      tokens[tokens.length - 1] = { type, text: last.text + text };
    } else {
      tokens.push({ type, text });
    }
  }
  return tokens;
}
