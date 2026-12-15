import { useMemo, useState } from 'react';
import { JsonSyntaxError, parseSamples } from '../core/index.ts';
import type { z } from 'zod';
import type { Conversion } from './useConversion.ts';

interface SampleResult {
  readonly ok: boolean;
  readonly issues: readonly string[];
}

function check(schema: z.ZodType, sample: unknown): SampleResult {
  const result = schema.safeParse(sample);
  if (result.success) return { ok: true, issues: [] };
  return {
    ok: false,
    issues: result.error.issues.map((issue) => {
      const where = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)';
      return `${where}: ${issue.message}`;
    }),
  };
}

export function ValidatePanel({ conversion }: { conversion: Conversion }) {
  const { schema, samples, model } = conversion;
  const results = useMemo(() => samples.map((s) => check(schema, s)), [schema, samples]);
  const passed = results.filter((r) => r.ok).length;

  return (
    <div className="flex flex-col gap-4 p-4 text-sm">
      <p className="text-muted">
        <span className="font-mono text-text">{model.rootName}Schema</span>, built at runtime from the inferred model,
        checked against every input sample:{' '}
        <span className={passed === results.length ? 'text-ok' : 'text-bad'}>
          {passed}/{results.length} passed
        </span>
      </p>
      <ul className="flex flex-col gap-1.5">
        {results.map((result, i) => (
          <ResultRow key={i} label={`Sample ${i + 1}`} result={result} />
        ))}
      </ul>
      <TryPayload schema={schema} />
    </div>
  );
}

function ResultRow({ label, result }: { label: string; result: SampleResult }) {
  return (
    <li className="rounded-lg border border-border bg-bg px-3 py-2">
      <div className="flex items-center justify-between">
        <span>{label}</span>
        <span className={`font-mono text-xs ${result.ok ? 'text-ok' : 'text-bad'}`}>{result.ok ? 'pass' : 'fail'}</span>
      </div>
      {result.issues.length > 0 && (
        <ul className="mt-1.5 font-mono text-xs text-muted">
          {result.issues.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

function TryPayload({ schema }: { schema: z.ZodType }) {
  const [text, setText] = useState('');
  const outcome = useMemo(() => {
    if (text.trim() === '') return undefined;
    try {
      return parseSamples(text).samples.map((s) => check(schema, s));
    } catch (error) {
      return error instanceof JsonSyntaxError ? error.message : String(error);
    }
  }, [text, schema]);

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <label htmlFor="try-payload" className="text-muted">
        Try another payload against the schema
      </label>
      <textarea
        id="try-payload"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
        spellCheck={false}
        rows={5}
        placeholder='{ "status": "lost" }'
        className="scrollbar-thin resize-y rounded-lg border border-border bg-bg px-3 py-2 font-mono text-[13px] outline-none placeholder:text-muted/60 focus:border-accent/70"
      />
      {typeof outcome === 'string' && <p className="text-xs text-bad">{outcome}</p>}
      {Array.isArray(outcome) && (
        <ul className="flex flex-col gap-1.5">
          {outcome.map((result, i) => (
            <ResultRow key={i} label={outcome.length === 1 ? 'Payload' : `Payload ${i + 1}`} result={result} />
          ))}
        </ul>
      )}
    </div>
  );
}
