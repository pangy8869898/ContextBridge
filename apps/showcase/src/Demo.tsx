import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Check, RotateCcw } from 'lucide-react';
import { APPS, AppDot, MacWindow, type AppName } from './ui';

type Phase = 'choose' | 'authorize' | 'transfer' | 'continue' | 'next';
type Guide = 'picker' | 'authorize' | 'transfer' | 'continue' | null;

interface Card {
  id: string;
  source: AppName;
  text: string;
  approved: boolean;
  sentTo: AppName[];
  enter?: 'l';
}

interface Ghost {
  card: Card;
  x: number;
  y: number;
  w: number;
  dx: number;
  dy: number;
  s: number;
}

const ASK = 'Help me plan an AI research assistant that summarizes papers.';
const PLAN = 'Project plan: document retrieval, citation tracking, and structured research summaries.';

const START: Card[] = [{ id: 'plan', source: 'ChatGPT', text: PLAN, approved: true, sentTo: [] }];

const WORK: Record<AppName, { reply: string; card: string }> = {
  ChatGPT: {
    reply: 'Using your project memory: a two-week milestone plan, with an evaluation checkpoint each week.',
    card: 'Milestones: two weeks, with a weekly evaluation checkpoint.',
  },
  'Claude Desktop': {
    reply: 'Building on your plan: add source verification and document-level evaluation.',
    card: 'Add source verification and document-level evaluation.',
  },
  Cursor: {
    reply: 'Following your plan: scaffolded retrieval, citation, and summary modules.',
    card: 'Code: retrieval, citation, and summary modules scaffolded.',
  },
};

const SOURCE_NOTE: Record<AppName, string> = {
  ChatGPT: 'Saving from ChatGPT is simulated. ChatGPT integration is in progress.',
  'Claude Desktop': 'Saving a draft from Claude Desktop has been verified live. It is simulated here.',
  Cursor: 'Saving a draft from Cursor has been verified live. It is simulated here.',
};

const TARGET_NOTE: Record<AppName, string> = {
  ChatGPT: 'Simulated path. ChatGPT copy is verified. ChatGPT MCP retrieval is not.',
  'Claude Desktop':
    'Simulated path. Claude Desktop reading approved memory, including a Cursor contribution, has been verified live.',
  Cursor:
    'Simulated path. Cursor reading an approved Claude Desktop record has been verified live. A later installed-runtime reload has not been observed.',
};

const ACTIONS = ['Choose your AI', 'Authorize memory', 'Transfer context', 'Continue working'];
const STEP: Record<Phase, number> = { choose: 0, next: 0, authorize: 1, transfer: 2, continue: 3 };

const short = (app: AppName) => (app === 'Claude Desktop' ? 'Claude' : app);
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Demo() {
  const [phase, setPhase] = useState<Phase>('choose');
  const [source, setSource] = useState<AppName>('ChatGPT');
  const [sourceOut, setSourceOut] = useState<string | null>(null);
  const [target, setTarget] = useState<AppName | null>(null);
  const [cards, setCards] = useState<Card[]>(START);
  const [shared, setShared] = useState<string[]>([]);
  const [session, setSession] = useState<AppName | null>(null);
  const [ended, setEnded] = useState<AppName | null>(null);
  const [received, setReceived] = useState<Card[]>([]);
  const [reply, setReply] = useState<string | null>(null);
  const [saved, setSaved] = useState<'new' | 'exists' | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [ghostsGo, setGhostsGo] = useState(false);
  const [returning, setReturning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(1);
  const timers = useRef<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const landingRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const current = phase === 'next' && target ? target : source;
  const sharedCards = cards.filter((card) => card.approved && shared.includes(card.id));

  const guide: Guide = busy
    ? null
    : phase === 'choose' || phase === 'next'
      ? 'picker'
      : phase === 'authorize'
        ? 'authorize'
        : phase === 'transfer'
          ? 'transfer'
          : 'continue';

  const instruction =
    guide === 'picker'
      ? phase === 'next'
        ? 'Click to choose your next AI. Any app, including one you used before.'
        : 'Click to choose your AI.'
      : guide === 'authorize'
        ? `Choose what ${short(target!)} may read, then click Authorize.`
        : guide === 'transfer'
          ? `Click to transfer the authorized memory to ${target}.`
          : guide === 'continue'
            ? `Click to continue working in ${target}.`
            : 'Moving memory…';

  function choose(app: AppName) {
    if (busy || app === current || (app === target && phase !== 'next')) return;
    if (phase === 'next' && target) {
      setSource(target);
      setSourceOut(reply);
      setRound((value) => value + 1);
    }
    setEnded(session && session !== app ? session : null);
    setSession(null);
    setTarget(app);
    setShared(cards.filter((card) => card.approved).map((card) => card.id));
    setReceived([]);
    setReply(null);
    setSaved(null);
    setPhase('authorize');
  }

  function toggleShare(id: string) {
    if (phase !== 'authorize') return;
    setShared((ids) => (ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]));
  }

  function approve(id: string) {
    if (busy) return;
    setCards((all) => all.map((card) => (card.id === id ? { ...card, approved: true } : card)));
    if (phase === 'authorize') setShared((ids) => [...ids, id]);
  }

  function authorize() {
    if (busy || phase !== 'authorize' || !target || sharedCards.length === 0) return;
    setSession(target);
    setEnded(null);
    setPhase('transfer');
  }

  function endAccess() {
    if (busy || !session) return;
    setEnded(session);
    setSession(null);
    if (phase === 'transfer' || phase === 'continue') {
      setPhase('authorize');
      setReceived([]);
      setReply(null);
    }
  }

  function transfer() {
    if (busy || phase !== 'transfer' || !target) return;
    const to = target;
    const sent = sharedCards;
    setBusy(true);

    const root = rootRef.current?.getBoundingClientRect();
    const landing = landingRef.current?.getBoundingClientRect();
    const flying: Ghost[] = [];
    if (root && landing && !prefersReducedMotion()) {
      sent.forEach((card, i) => {
        const from = cardRefs.current.get(card.id)?.getBoundingClientRect();
        if (!from) return;
        flying.push({
          card,
          x: from.left - root.left,
          y: from.top - root.top,
          w: from.width,
          dx: landing.left - from.left,
          dy: landing.top - from.top + i * 14,
          s: landing.width / from.width,
        });
      });
    }
    setGhosts(flying);
    setGhostsGo(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setGhostsGo(true)));

    const duration = flying.length ? 1000 + (flying.length - 1) * 160 : 250;
    later(() => {
      setGhosts([]);
      setReceived(sent);
      setCards((all) =>
        all.map((card) => (sent.some((item) => item.id === card.id) && !card.sentTo.includes(to) ? { ...card, sentTo: [...card.sentTo, to] } : card)),
      );
      setBusy(false);
      setPhase('continue');
    }, duration);
  }

  function continueWork() {
    if (busy || phase !== 'continue' || !target) return;
    const from = target;
    const exists = cards.some((card) => card.id === from);
    setBusy(true);
    setReply(WORK[from].reply);
    later(() => {
      setSaved(exists ? 'exists' : 'new');
      if (exists) return;
      setReturning(true);
      setCards((all) => [...all, { id: from, source: from, text: WORK[from].card, approved: false, sentTo: [], enter: 'l' }]);
    }, 500);
    later(() => {
      setReturning(false);
      setBusy(false);
      setPhase('next');
    }, 1500);
  }

  function reset() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setPhase('choose');
    setSource('ChatGPT');
    setSourceOut(null);
    setTarget(null);
    setCards(START);
    setShared([]);
    setSession(null);
    setEnded(null);
    setReceived([]);
    setReply(null);
    setSaved(null);
    setGhosts([]);
    setReturning(false);
    setBusy(false);
    setRound(1);
  }

  const step = STEP[phase];
  const complete = (phase === 'continue' || phase === 'next') && received.length > 0;

  return (
    <div className="reveal">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
          Interactive simulation. Sample data, no AI accounts connected.
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition hover:border-soft hover:text-text active:scale-[0.97]"
        >
          <RotateCcw size={14} aria-hidden /> Reset
        </button>
      </div>

      <ol className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4" aria-label="Demo actions">
        {ACTIONS.map((title, index) => {
          const lit = phase === 'next' ? index === 0 : index === step;
          const doneHere = phase === 'next' || index < step;
          return (
            <li key={title} aria-current={lit ? 'step' : undefined}>
              <div className="h-px w-full overflow-hidden bg-line">
                <div
                  className="h-full bg-accent transition-[width] duration-700"
                  style={{ width: doneHere && !lit ? '100%' : lit ? '35%' : '0%' }}
                />
              </div>
              <p className={`mt-3 font-mono text-xs ${doneHere || lit ? 'text-accent' : 'text-muted'}`}>
                0{index + 1}
                {doneHere && !lit ? <Check size={12} className="ml-1.5 inline" aria-label="done" /> : null}
              </p>
              <p className={`mt-1 text-sm transition-colors ${lit ? 'text-text' : 'text-muted'}`}>{title}</p>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 h-4 text-xs text-muted">
        {round > 1 || phase === 'next' ? `Round ${round}. Switch to any app; the project memory comes with you.` : ''}
      </p>
      <p className="sr-only" aria-live="polite">
        {instruction}
      </p>

      <div ref={rootRef} className="relative mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_40px_minmax(0,1.15fr)_40px_minmax(0,1fr)]">
        <Column label="Source AI" note="Where you worked last">
          <MacWindow
            title={
              <span key={source} className="arrive inline-flex items-center gap-2">
                <AppDot app={source} /> {source}
              </span>
            }
          >
            <div key={`${source}-${round}`} className="arrive flex min-h-[460px] flex-col gap-3 p-5">
              {sourceOut ? (
                <Bubble from="Latest work">{sourceOut}</Bubble>
              ) : (
                <>
                  <Bubble user>{ASK}</Bubble>
                  <Bubble>{PLAN}</Bubble>
                </>
              )}
              <div className="mt-auto space-y-1.5 pt-4 text-xs leading-5 text-muted">
                <p>The chat history stays in {source}. It is not synced.</p>
                <p>{SOURCE_NOTE[source]}</p>
              </div>
            </div>
          </MacWindow>
        </Column>

        <Wire flow={null} />

        <Column label="ContextBridge" note="You decide what is shared" accent>
          <MacWindow title="ContextBridge">
            <div className="flex min-h-[460px] flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium tracking-[0.12em] text-muted uppercase">Project</p>
                  <p className="mt-1 font-medium">AI Research Assistant</p>
                </div>
                <AccessBadge session={session} ended={ended} onEnd={endAccess} disabled={busy} />
              </div>

              <p className="mt-6 text-[11px] font-medium tracking-[0.12em] text-muted uppercase">Project memory</p>
              <div className="mt-2 space-y-2.5">
                {cards.map((card) => {
                  const flying = ghosts.some((ghost) => ghost.card.id === card.id);
                  return (
                    <MemoryCard
                      key={card.id}
                      card={card}
                      cardRef={(el) => {
                        if (el) cardRefs.current.set(card.id, el);
                        else cardRefs.current.delete(card.id);
                      }}
                      className={`${card.enter === 'l' ? 'fly-l' : ''} ${flying ? 'border-accent/50 bg-accent/[0.05]' : ''}`}
                      footer={
                        phase === 'authorize' && target ? (
                          card.approved ? (
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
                              <input
                                type="checkbox"
                                checked={shared.includes(card.id)}
                                onChange={() => toggleShare(card.id)}
                                className="h-3.5 w-3.5 accent-[#8aa6ff]"
                              />
                              Share with {short(target)}
                            </label>
                          ) : (
                            <span className="text-xs text-muted">Approve it to share it</span>
                          )
                        ) : (
                          <span className="text-xs text-muted">
                            {card.sentTo.length
                              ? `Sent to ${card.sentTo.map(short).join(', ')}`
                              : card.approved
                                ? 'Not sent yet'
                                : 'Held here until you approve'}
                          </span>
                        )
                      }
                      action={
                        !card.approved ? (
                          <button
                            type="button"
                            onClick={() => approve(card.id)}
                            disabled={busy}
                            className="rounded-md border border-accent/50 px-2.5 py-1 text-xs text-accent transition hover:bg-accent/10 active:scale-[0.97]"
                          >
                            Approve
                          </button>
                        ) : null
                      }
                    />
                  );
                })}
              </div>

              <div className="mt-auto pt-6">
                {phase === 'authorize' && target ? (
                  <Guided show={guide === 'authorize'} tip={`Authorize ${short(target)}`}>
                    <Primary guided={guide === 'authorize'} disabled={sharedCards.length === 0} onClick={authorize}>
                      Authorize {sharedCards.length} {sharedCards.length === 1 ? 'card' : 'cards'} for {short(target)}
                    </Primary>
                  </Guided>
                ) : null}
                {phase === 'transfer' && target ? (
                  <Guided show={guide === 'transfer'} tip="Send it">
                    <Primary guided={guide === 'transfer'} disabled={busy} onClick={transfer}>
                      {busy ? 'Transferring…' : `Transfer context to ${short(target)}`} <ArrowRight size={14} aria-hidden />
                    </Primary>
                  </Guided>
                ) : null}
                {complete && target ? (
                  <Done>
                    Sent {received.length} {received.length === 1 ? 'card' : 'cards'} to {target}
                  </Done>
                ) : null}
                <p className="mt-3 text-xs leading-5 text-muted">
                  Memory stays here whichever AI you use. Only cards you authorize leave, and only to the app you pick.
                </p>
              </div>
            </div>
          </MacWindow>
        </Column>

        <Wire flow={busy && phase === 'transfer' ? 'out' : returning ? 'in' : null} />

        <Column label="Preferred AI" note="Your choice, any time">
          <Guided show={guide === 'picker'} tip={phase === 'next' ? 'Choose your next AI' : 'Click to choose your AI'}>
            <div
              role="radiogroup"
              aria-label="Choose your AI"
              className={`mb-3 grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-raised p-1 transition ${
                guide === 'picker' ? 'guide' : ''
              }`}
            >
              {APPS.map((app) => {
                const isCurrent = app === current;
                const selected = app === target && phase !== 'next';
                return (
                  <button
                    key={app}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={isCurrent ? `${app}, the app you are in` : app}
                    disabled={busy || isCurrent || selected}
                    onClick={() => choose(app)}
                    className={`flex flex-col items-center gap-1 rounded-lg px-2 py-2.5 text-sm transition duration-200 disabled:cursor-default ${
                      selected
                        ? 'bg-white/[0.1] text-text ring-1 ring-accent/60'
                        : isCurrent
                          ? 'text-dim'
                          : 'text-text hover:bg-white/[0.07] active:scale-[0.96]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <AppDot app={app} /> {short(app)}
                    </span>
                    <span className="text-[10px] text-muted">
                      {isCurrent ? 'You are here' : selected ? 'Selected' : 'Choose'}
                    </span>
                  </button>
                );
              })}
            </div>
          </Guided>

          <MacWindow
            className={`transition-colors duration-500 ${target && phase !== 'next' ? 'border-accent/40' : ''}`}
            title={
              target ? (
                <span key={target} className="arrive inline-flex items-center gap-2 text-text">
                  <AppDot app={target} /> {target}
                </span>
              ) : (
                'Your next AI'
              )
            }
          >
            <div key={`${target}-${round}`} className="arrive flex min-h-[384px] flex-col gap-3 p-5">
              <div ref={landingRef}>
                {!target ? (
                  <Empty>Choose any AI above. The project memory will follow you there.</Empty>
                ) : received.length === 0 ? (
                  <>
                    <Empty>
                      {ended === target
                        ? `Access ended. ${target} can no longer read this project.`
                        : session
                          ? `${target} is authorized. Waiting for the transfer.`
                          : `${target} has none of this project yet. Authorize what it may read.`}
                    </Empty>
                    {busy ? (
                      <p className="mt-3 font-mono text-xs text-muted">
                        → get_project_context <span className="text-accent">· simulated</span>
                      </p>
                    ) : null}
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="arrive flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-xs text-accent">
                      <Check size={13} aria-hidden /> Transfer complete · {received.length}{' '}
                      {received.length === 1 ? 'card' : 'cards'} received
                    </p>
                    {received.map((card, i) => (
                      <MemoryCard
                        key={card.id}
                        card={card}
                        className="arrive"
                        style={{ animationDelay: `${i * 80}ms` }}
                        footer={<span className="text-xs text-muted">To {target}</span>}
                      />
                    ))}
                  </div>
                )}
              </div>
              {reply ? <Bubble>{reply}</Bubble> : null}
              {phase === 'continue' && !reply ? (
                <Guided show={guide === 'continue'} tip="Keep going">
                  <Primary guided={guide === 'continue'} onClick={continueWork}>
                    Continue working
                  </Primary>
                </Guided>
              ) : null}
              {saved === 'new' ? <Done>Saved to ContextBridge as a pending draft</Done> : null}
              {saved === 'exists' ? <Done>This contribution is already in project memory</Done> : null}
              {target ? <p className="mt-auto pt-4 text-xs leading-5 text-muted">{TARGET_NOTE[target]}</p> : null}
            </div>
          </MacWindow>
        </Column>

        {ghosts.map((ghost, i) => (
          <div
            key={ghost.card.id}
            aria-hidden
            className="ghost pointer-events-none absolute z-20 origin-top-left"
            style={{
              left: ghost.x,
              top: ghost.y,
              width: ghost.w,
              transitionDelay: `${i * 160}ms`,
              transform: ghostsGo ? `translate(${ghost.dx}px, ${ghost.dy}px) scale(${ghost.s})` : 'none',
            }}
          >
            <MemoryCard
              card={ghost.card}
              className="border-accent/60 bg-panel shadow-[0_24px_60px_-20px_rgba(138,166,255,0.45)]"
              footer={
                <span className="inline-flex items-center gap-1.5 text-xs text-accent">
                  <ArrowRight size={12} /> {target}
                </span>
              }
            />
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
        <div className="bg-raised p-5">
          <p className="text-[11px] font-medium tracking-[0.12em] text-muted uppercase">
            Input · what {target ? short(target) : 'the next AI'} receives
          </p>
          {target ? (
            <ul className="mt-3 space-y-2 text-sm leading-6">
              {(received.length ? received : sharedCards).map((card) => (
                <li key={card.id} className="flex gap-2.5">
                  <AppDot app={card.source} className="mt-2" />
                  <span>
                    <span className="text-muted">{short(card.source)} · </span>
                    {card.text}
                  </span>
                </li>
              ))}
              {!received.length && !sharedCards.length ? <li className="text-muted">Nothing authorized.</li> : null}
              <li className="text-xs text-muted">
                {received.length ? 'Received. Nothing else from the project was sent.' : 'Not sent yet.'}
              </li>
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Nothing yet. Choose an AI to see exactly what it would receive.</p>
          )}
        </div>
        <div className="bg-raised p-5">
          <p className="text-[11px] font-medium tracking-[0.12em] text-muted uppercase">
            Output · what {target ? short(target) : 'it'} returns
          </p>
          {reply ? (
            <div className="mt-3 text-sm leading-6">
              <p>{reply}</p>
              <p className="mt-2 text-xs text-muted">Saved as a pending draft. It is shared only after you approve it.</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">Nothing yet. Transfer the context, then continue working.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Column({ label, note, accent = false, children }: { label: string; note: string; accent?: boolean; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className={`text-sm font-medium ${accent ? 'text-accent' : 'text-text'}`}>{label}</h3>
        <span className="text-xs text-muted">{note}</span>
      </div>
      {children}
    </section>
  );
}

function Wire({ flow }: { flow: 'in' | 'out' | null }) {
  return (
    <div className={`wire h-12 lg:mt-8 lg:h-auto ${flow ? `wire-${flow}` : ''}`} aria-hidden>
      {flow ? [0, 1, 2].map((i) => <span key={i} className="wire-dot" style={{ animationDelay: `${i * 0.28}s` }} />) : null}
    </div>
  );
}

function Guided({ show, tip, children }: { show: boolean; tip: string; children: ReactNode }) {
  return (
    <div>
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ${show ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
        aria-hidden
      >
        <div className="overflow-hidden">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-1 text-xs text-accent">
            <ArrowDown size={12} className="tip-arrow" /> {tip}
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}

function AccessBadge({
  session,
  ended,
  onEnd,
  disabled,
}: {
  session: AppName | null;
  ended: AppName | null;
  onEnd: () => void;
  disabled: boolean;
}) {
  if (session) {
    return (
      <div className="arrive flex shrink-0 flex-col items-end gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-2.5 py-1 text-xs text-accent">
          <AppDot app={session} /> Access · {short(session)}
        </span>
        <button
          type="button"
          onClick={onEnd}
          disabled={disabled}
          className="text-xs text-muted underline-offset-2 transition hover:text-text hover:underline"
        >
          End access
        </button>
      </div>
    );
  }
  return (
    <span className="mt-1 shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-muted">
      {ended ? `${short(ended)} access ended` : 'No app has access'}
    </span>
  );
}

function MemoryCard({
  card,
  cardRef,
  className = '',
  style,
  footer,
  action,
}: {
  card: Card;
  cardRef?: (el: HTMLDivElement | null) => void;
  className?: string;
  style?: CSSProperties;
  footer: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      ref={cardRef}
      className={`rounded-xl border border-line bg-raised p-3.5 transition-colors duration-500 ${className}`}
      style={style}
    >
      <div className="flex items-center gap-2 text-xs text-muted">
        <AppDot app={card.source} />
        From {card.source}
        <span
          className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
            card.approved ? 'bg-white/[0.06] text-text' : 'border border-dashed border-soft'
          }`}
        >
          {card.approved ? <Check size={11} aria-hidden /> : null}
          {card.approved ? 'Approved' : 'Pending'}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6">{card.text}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        {footer}
        {action}
      </div>
    </div>
  );
}

function Primary({
  guided,
  disabled = false,
  onClick,
  children,
}: {
  guided: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-ink transition duration-200 hover:brightness-110 active:scale-[0.97] disabled:cursor-default disabled:opacity-50 disabled:hover:brightness-100 ${
        guided && !disabled ? 'guide' : ''
      }`}
    >
      {children}
    </button>
  );
}

function Bubble({ user = false, from, children }: { user?: boolean; from?: string; children: ReactNode }) {
  return (
    <div
      className={`arrive max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-6 ${
        user ? 'ml-auto bg-soft' : 'border border-line bg-raised'
      }`}
    >
      {from ? <p className="mb-1 text-xs text-muted">{from}</p> : null}
      {children}
    </div>
  );
}

function Done({ children }: { children: ReactNode }) {
  return (
    <p className="arrive inline-flex items-center gap-2 text-sm text-muted">
      <Check size={14} className="shrink-0 text-accent" aria-hidden /> {children}
    </p>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line p-4 text-sm leading-6 text-muted">{children}</p>;
}
