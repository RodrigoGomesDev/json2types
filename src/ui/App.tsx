import { useDeferredValue, useEffect, useState } from 'react';
import { examples } from './examples.ts';
import type { Example } from './examples.ts';
import { InputPanel } from './InputPanel.tsx';
import { OptionsPanel } from './OptionsPanel.tsx';
import { OutputPanel } from './OutputPanel.tsx';
import { loadOptions, saveOptions } from './options.ts';
import type { AppOptions } from './options.ts';
import { useConversion } from './useConversion.ts';

const initialExample = examples.find((e) => e.id === 'orders') ?? examples[0];

export function App() {
  const [text, setText] = useState(initialExample?.text ?? '');
  const [activeExample, setActiveExample] = useState<string | undefined>(initialExample?.id);
  const [options, setOptions] = useState<AppOptions>(() => ({
    ...loadOptions(),
    rootName: initialExample?.rootName ?? 'Root',
  }));

  useEffect(() => {
    saveOptions(options);
  }, [options]);

  const deferredText = useDeferredValue(text);
  const deferredOptions = useDeferredValue(options);
  const result = useConversion(deferredText, deferredOptions);
  const stale = deferredText !== text || deferredOptions !== options;

  const loadExample = (example: Example) => {
    setText(example.text);
    setActiveExample(example.id);
    setOptions((o) => ({ ...o, rootName: example.rootName }));
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-[1480px] flex-col px-4 pb-8 sm:px-6 lg:px-8">
      <Header />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium tracking-wide text-muted uppercase">Examples</span>
        {examples.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => {
              loadExample(example);
            }}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              activeExample === example.id
                ? 'border-accent/60 bg-accent/15 text-text'
                : 'border-border bg-surface text-muted hover:border-[#3a3a44] hover:text-text'
            }`}
          >
            {example.label}
          </button>
        ))}
      </div>

      <main className="grid flex-1 gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <InputPanel
            text={text}
            onChange={(value) => {
              setText(value);
              setActiveExample(undefined);
            }}
            result={result}
          />
          <OptionsPanel options={options} onChange={setOptions} />
        </div>
        <OutputPanel result={result} stale={stale} />
      </main>

      <footer className="mt-8 text-center text-xs text-muted">
        Everything runs locally in your browser. Nothing you paste leaves this page.
      </footer>
    </div>
  );
}

function Header() {
  return (
    <header className="flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface font-mono text-lg font-medium text-accent">
          {'{}'}
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">json2types</h1>
          <p className="text-sm text-muted">
            Paste JSON samples, get TypeScript types, Zod schemas and JSON Schema, live.
          </p>
        </div>
      </div>
      <nav className="flex gap-2 text-sm">
        <a
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted transition-colors hover:text-text"
          href="https://github.com/RodrigoGomesDev/json2types"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
        <a
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-muted transition-colors hover:text-text"
          href="https://rodrigogomesdev-com.vercel.app"
          target="_blank"
          rel="noreferrer"
        >
          Author
        </a>
      </nav>
    </header>
  );
}
