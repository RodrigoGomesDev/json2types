import type { ReactNode } from 'react';
import type { AppOptions } from './options.ts';

interface OptionsPanelProps {
  readonly options: AppOptions;
  readonly onChange: (options: AppOptions) => void;
}

export function OptionsPanel({ options, onChange }: OptionsPanelProps) {
  const set = <K extends keyof AppOptions>(key: K, value: AppOptions[K]) => {
    onChange({ ...options, [key]: value });
  };

  return (
    <section className="rounded-xl border border-border bg-surface">
      <h2 className="border-b border-border px-4 py-2.5 text-sm font-medium">Options</h2>
      <div className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
        <Field label="Root type name">
          <input
            value={options.rootName}
            onChange={(e) => {
              set('rootName', e.target.value);
            }}
            spellCheck={false}
            className="w-full rounded-lg border border-border bg-bg px-3 py-1.5 font-mono text-sm outline-none focus:border-accent/70"
          />
        </Field>
        <Field label="Declarations">
          <Segmented
            value={options.declaration}
            onChange={(v) => {
              set('declaration', v);
            }}
            choices={[
              ['interface', 'interface'],
              ['type', 'type'],
            ]}
          />
        </Field>
        <Field label="Optional fields">
          <Segmented
            value={options.optionalStyle}
            onChange={(v) => {
              set('optionalStyle', v);
            }}
            choices={[
              ['optional', 'a?: T'],
              ['optional-undefined', 'a?: T | undefined'],
            ]}
          />
        </Field>
        <Field label={`Enum threshold: ${options.enumThreshold} values`}>
          <input
            type="range"
            min={2}
            max={20}
            value={options.enumThreshold}
            disabled={!options.detectEnums}
            onChange={(e) => {
              set('enumThreshold', Number(e.target.value));
            }}
            className="w-full accent-accent disabled:opacity-40"
          />
        </Field>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:col-span-2 sm:grid-cols-3">
          <Toggle label="Detect enums" checked={options.detectEnums} onChange={(v) => { set('detectEnums', v); }} />
          <Toggle label="Detect formats" checked={options.detectFormats} onChange={(v) => { set('detectFormats', v); }} />
          <Toggle label="Detect unions" checked={options.detectUnions} onChange={(v) => { set('detectUnions', v); }} />
          <Toggle label="readonly" checked={options.readonly} onChange={(v) => { set('readonly', v); }} />
          <Toggle label="export" checked={options.exportKeyword} onChange={(v) => { set('exportKeyword', v); }} />
        </div>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  choices,
}: {
  value: T;
  onChange: (value: T) => void;
  choices: readonly (readonly [T, string])[];
}) {
  return (
    <div className="flex rounded-lg border border-border bg-bg p-0.5">
      {choices.map(([choice, label]) => (
        <button
          key={choice}
          type="button"
          aria-pressed={value === choice}
          onClick={() => {
            onChange(choice);
          }}
          className={`flex-1 rounded-md px-2 py-1 font-mono text-xs whitespace-nowrap transition-colors ${
            value === choice ? 'bg-accent/20 text-text' : 'text-muted hover:text-text'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-muted select-none hover:text-text">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="size-4 rounded accent-accent"
      />
      {label}
    </label>
  );
}
