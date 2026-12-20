import { useState } from 'react';
import { Check } from 'lucide-react';
import { APPS, AppDot, type AppName } from './ui';

const ROLE: Record<AppName, { verb: string; line: string }> = {
  ChatGPT: { verb: 'Plan', line: 'Picks up the project and drafts the next milestone.' },
  'Claude Desktop': { verb: 'Explore', line: 'Reads the same project and explores the evaluation approach.' },
  Cursor: { verb: 'Build', line: 'Opens the same project and starts on the code.' },
};

const MEMORY: { source: AppName; text: string }[] = [
  { source: 'ChatGPT', text: 'Retrieval, citations, summaries' },
  { source: 'Claude Desktop', text: 'Source verification' },
  { source: 'Cursor', text: 'Module layout in TypeScript' },
];

const HEIGHT = 440;
const CENTER: Record<AppName, number> = { ChatGPT: 68, 'Claude Desktop': 220, Cursor: 372 };
const STROKE: Record<AppName, string> = {
  ChatGPT: 'stroke-chatgpt',
  'Claude Desktop': 'stroke-claude',
  Cursor: 'stroke-cursor',
};
const FILL: Record<AppName, string> = {
  ChatGPT: 'fill-chatgpt',
  'Claude Desktop': 'fill-claude',
  Cursor: 'fill-cursor',
};

const pathTo = (app: AppName) => `M0 ${HEIGHT / 2} C 50 ${HEIGHT / 2}, 50 ${CENTER[app]}, 100 ${CENTER[app]}`;

export function Chooser() {
  const [app, setApp] = useState<AppName>('Claude Desktop');
  const [pulse, setPulse] = useState(0);
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function pick(next: AppName) {
    if (next === app) return;
    setApp(next);
    setPulse((value) => value + 1);
  }

  return (
    <div className="reveal mx-auto mt-20 max-w-5xl px-6 text-left">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_100px_minmax(0,1fr)]">
        <div className="flex flex-col rounded-3xl border border-accent/25 bg-panel p-6 lg:h-[440px]">
          <p className="text-[11px] tracking-[0.14em] text-accent uppercase">ContextBridge · Project</p>
          <p className="mt-2 text-xl font-semibold tracking-tight">AI Research Assistant</p>
          <p className="mt-6 text-[11px] tracking-[0.12em] text-muted uppercase">Project memory</p>
          <ul className="mt-2 space-y-2">
            {MEMORY.map((item, i) => (
              <li
                key={`${item.text}-${pulse}`}
                className={`flex items-center gap-2.5 rounded-xl border border-line bg-raised px-3.5 py-3 text-sm ${
                  pulse ? 'ping-row' : ''
                }`}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <AppDot app={item.source} />
                <span className="min-w-0 flex-1 leading-5">{item.text}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                  <Check size={11} aria-hidden /> Approved
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex items-center justify-between gap-3 pt-6 text-sm">
            <span className="text-muted">Shared with</span>
            <span
              key={app}
              className="arrive inline-flex items-center gap-2 rounded-full border border-accent/40 px-3 py-1 text-text"
            >
              <AppDot app={app} /> {app}
            </span>
          </div>
        </div>

        <svg width="100" height={HEIGHT} viewBox={`0 0 100 ${HEIGHT}`} className="hidden lg:block" aria-hidden>
          {APPS.map((name) => (
            <path
              key={name}
              d={pathTo(name)}
              fill="none"
              strokeWidth="1.5"
              className={`transition-opacity duration-500 ${name === app ? 'stroke-soft' : 'stroke-line'}`}
            />
          ))}
          <path
            key={`flow-${app}`}
            d={pathTo(app)}
            fill="none"
            strokeWidth="1.6"
            strokeLinecap="round"
            className={`flow-path ${STROKE[app]}`}
          />
          {reduced
            ? null
            : [0, 0.35, 0.7].map((delay) => (
                <circle key={`${app}-${pulse}-${delay}`} r="3.5" className={FILL[app]} opacity="0">
                  <animate attributeName="opacity" values="0;1;1;0" dur="1.4s" begin={`${delay}s`} repeatCount="indefinite" />
                  <animateMotion dur="1.4s" begin={`${delay}s`} repeatCount="indefinite" path={pathTo(app)} />
                </circle>
              ))}
        </svg>

        <div className="drop relative mx-auto h-10 w-px bg-line lg:hidden" aria-hidden />

        <div role="radiogroup" aria-label="Choose an AI application" className="grid grid-cols-1 gap-4 lg:h-[440px] lg:grid-rows-3">
          {APPS.map((name) => {
            const selected = name === app;
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => pick(name)}
                className={`flex flex-col justify-center rounded-2xl border px-5 py-4 text-left transition duration-300 ${
                  selected
                    ? 'border-accent/50 bg-white/[0.05] shadow-[0_20px_60px_-30px_rgba(138,166,255,0.5)]'
                    : 'border-line bg-raised hover:border-soft'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <AppDot app={name} className={selected ? 'h-2.5 w-2.5' : ''} />
                  <span className={`font-medium ${selected ? 'text-lg' : 'text-base text-muted'}`}>{name}</span>
                  <span className="ml-auto text-xs text-muted">{ROLE[name].verb}</span>
                </span>
                {selected ? (
                  <span key={pulse} className="arrive mt-3 block">
                    <span className="flex items-center gap-2 text-sm text-text">
                      <span className="flex -space-x-0.5" aria-hidden>
                        {MEMORY.map((item) => (
                          <AppDot key={item.text} app={item.source} className="ring-2 ring-panel" />
                        ))}
                      </span>
                      Same project memory, now here
                    </span>
                    <span className="mt-1 block text-sm leading-6 text-muted">{ROLE[name].line}</span>
                  </span>
                ) : (
                  <span className="mt-2 block text-sm text-dim">Your subscription. Your models.</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-5 text-center text-xs leading-5 text-muted">
        <span className={`mr-1 inline-flex items-center gap-1.5 ${pulse ? '' : 'text-accent'}`}>
          {pulse ? null : <span className="tip-arrow h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
          Click any app, in any order.
        </span>
        Illustration with sample data. ContextBridge carries context; it does not run,
        choose, or route models.
      </p>
    </div>
  );
}
