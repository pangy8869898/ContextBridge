import { Fragment, useState } from 'react';
import { AppDot, type AppName } from './ui';

interface Tier {
  id: string;
  title: string;
  items: { label: string; app?: AppName; live?: boolean }[];
  detail: string;
}

const TIERS: Tier[] = [
  {
    id: 'apps',
    title: 'AI applications',
    items: [
      { label: 'ChatGPT', app: 'ChatGPT', live: false },
      { label: 'Claude Desktop', app: 'Claude Desktop', live: true },
      { label: 'Cursor', app: 'Cursor', live: true },
    ],
    detail:
      'The apps people already pay for. ContextBridge does not replace them, call their APIs, or press Send. Claude Desktop and Cursor have retrieved authorized memory over MCP. ChatGPT copy is verified. ChatGPT MCP is not.',
  },
  {
    id: 'adapters',
    title: 'Application adapters & MCP',
    items: [{ label: 'Adapters' }, { label: 'MCP server' }, { label: 'stdio proxy' }],
    detail:
      'Each app connects in the way it supports. MCP clients reach one local server through a stdio proxy, using a credential limited to chosen projects.',
  },
  {
    id: 'core',
    title: 'ContextBridge Core',
    items: [
      { label: 'Projects' },
      { label: 'Context sessions' },
      { label: 'Authorization' },
      { label: 'Draft approval' },
    ],
    detail:
      'Decides what may be shared. A session names one project and one app. Anything an AI writes back waits as a draft until you approve it.',
  },
  {
    id: 'store',
    title: 'Project memory',
    items: [{ label: 'SQLite' }, { label: 'Full-text search' }],
    detail:
      'Memory lives in a local SQLite file. Search uses SQLite FTS5. There are no embeddings and no vector database.',
  },
];

export function Architecture() {
  const [active, setActive] = useState(TIERS[2]!);
  const index = TIERS.indexOf(active);

  return (
    <div className="reveal mt-16 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
      <div>
        {TIERS.map((tier, i) => (
          <Fragment key={tier.id}>
            {i > 0 ? <div className="drop relative mx-auto h-9 w-px bg-line" aria-hidden /> : null}
            <button
              type="button"
              onClick={() => setActive(tier)}
              aria-pressed={active.id === tier.id}
              className={`group flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 text-left transition ${
                active.id === tier.id
                  ? 'border-accent/50 bg-panel'
                  : 'border-line bg-raised hover:border-soft'
              } ${tier.id === 'core' ? 'py-6' : ''}`}
            >
              <span className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-muted">0{i + 1}</span>
                <span className={`font-medium ${tier.id === 'core' ? 'text-lg' : ''}`}>
                  {tier.title}
                </span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                {tier.items.map((item) => (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted"
                  >
                    {item.app ? (
                      <AppDot app={item.app} className={item.live ? '' : 'opacity-40'} />
                    ) : null}
                    {item.label}
                  </span>
                ))}
              </span>
            </button>
          </Fragment>
        ))}
      </div>

      <div className="lg:sticky lg:top-28 lg:self-start">
        <p className="font-mono text-xs text-accent">0{index + 1}</p>
        <h3 key={active.id} className="arrive mt-3 text-3xl font-semibold tracking-tight">
          {active.title}
        </h3>
        <p key={`${active.id}-detail`} className="arrive mt-4 text-base leading-7 text-muted">
          {active.detail}
        </p>
        <p className="mt-8 text-xs leading-5 text-muted">
          Select a layer. A faded dot marks an app whose connection is still in progress.
        </p>
      </div>
    </div>
  );
}
