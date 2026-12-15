import { useEffect, useMemo, useState } from 'react';
import { tokenize } from './highlight.ts';
import type { ConversionResult } from './useConversion.ts';
import { ValidatePanel } from './ValidatePanel.tsx';

const TABS = [
  { id: 'typescript', label: 'TypeScript', short: 'TS' },
  { id: 'zod', label: 'Zod', short: 'Zod' },
  { id: 'jsonSchema', label: 'JSON Schema', short: 'Schema' },
  { id: 'validate', label: 'Validate', short: 'Validate' },
] as const;

type TabId = (typeof TABS)[number]['id'];

interface OutputPanelProps {
  readonly result: ConversionResult;
  readonly stale: boolean;
}

export function OutputPanel({ result, stale }: OutputPanelProps) {
  const [tab, setTab] = useState<TabId>('typescript');
  const code = result.ok && tab !== 'validate' ? result.value[tab] : undefined;

  return (
    <section className="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface lg:max-h-[calc(100vh-150px)] lg:min-h-0">
      <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1.5">
        <div role="tablist" aria-label="Output format" className="scrollbar-thin flex gap-1 overflow-x-auto">
          {TABS.map(({ id, label, short }) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
              }}
              className={`rounded-lg px-2 py-1.5 text-[13px] whitespace-nowrap sm:px-3 sm:text-sm transition-colors ${
                tab === id ? 'bg-accent/15 text-text' : 'text-muted hover:text-text'
              }`}
            >
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        {code !== undefined && <CopyButton text={code} />}
      </div>
      <div
        role="tabpanel"
        className={`scrollbar-thin min-h-0 flex-1 overflow-auto transition-opacity ${stale ? 'opacity-70' : ''}`}
      >
        {!result.ok ? (
          <p className="p-4 text-sm text-muted">Fix the input to see the generated output.</p>
        ) : tab === 'validate' ? (
          <ValidatePanel conversion={result.value} />
        ) : (
          <CodeView code={code ?? ''} />
        )}
      </div>
    </section>
  );
}

function CodeView({ code }: { code: string }) {
  const tokens = useMemo(() => tokenize(code), [code]);
  return (
    <pre className="p-4 font-mono text-[13px] leading-relaxed">
      <code>
        {tokens.map((token, i) =>
          token.type === 'plain' ? token.text : (
            <span key={i} className={`tok-${token.type}`}>
              {token.text}
            </span>
          ),
        )}
      </code>
    </pre>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
        });
      }}
      className="shrink-0 rounded-lg border border-border px-3 py-1 text-xs text-muted transition-colors hover:border-accent/60 hover:text-text"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
