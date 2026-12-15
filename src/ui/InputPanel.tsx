import type { ConversionResult } from './useConversion.ts';

const KIND_LABEL = {
  object: 'single object',
  array: 'array of objects',
  documents: 'NDJSON / multiple documents',
  value: 'single value',
} as const;

interface InputPanelProps {
  readonly text: string;
  readonly onChange: (text: string) => void;
  readonly result: ConversionResult;
}

export function InputPanel({ text, onChange, result }: InputPanelProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <h2 className="text-sm font-medium">Input</h2>
        {result.ok ? (
          <span className="truncate text-xs text-muted">
            {result.value.samples.length} {result.value.samples.length === 1 ? 'sample' : 'samples'} ·{' '}
            {KIND_LABEL[result.value.kind]}
          </span>
        ) : (
          <span className="text-xs text-bad">Invalid JSON</span>
        )}
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        spellCheck={false}
        wrap="off"
        autoCapitalize="off"
        autoComplete="off"
        aria-label="JSON input"
        placeholder="Paste a JSON object, an array of objects, or NDJSON (one document per line)"
        className="scrollbar-thin min-h-[320px] flex-1 resize-none bg-transparent px-4 py-3 font-mono text-[13px] leading-relaxed text-text outline-none placeholder:text-muted/60 lg:min-h-[420px]"
      />
      {!result.ok && <ErrorDetails text={text} {...result.error} />}
    </section>
  );
}

function ErrorDetails({ text, message, line, column }: { text: string; message: string; line?: number; column?: number }) {
  const source = line === undefined ? undefined : text.split('\n')[line - 1];
  return (
    <div role="alert" className="border-t border-bad/30 bg-bad/5 px-4 py-3 text-sm">
      <p className="text-bad">
        {line !== undefined && column !== undefined && (
          <span className="font-medium">
            Line {line}, column {column}:{' '}
          </span>
        )}
        {message}
      </p>
      {source !== undefined && column !== undefined && (
        <pre className="scrollbar-thin mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-muted">
          {source.length > 0 ? source : ' '}
          {'\n'}
          <span className="text-bad">{' '.repeat(Math.max(0, column - 1))}^</span>
        </pre>
      )}
    </div>
  );
}
