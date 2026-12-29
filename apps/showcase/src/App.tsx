import { useEffect, useState } from 'react';
import { ArrowRight, Check, Github, X } from 'lucide-react';
import { Architecture } from './Architecture';
import { Chooser } from './Chooser';
import { Demo } from './Demo';
import { LiveWorkspace } from './live/Workspace';
import { APPS, AppDot, Logo, MacWindow, SectionHead } from './ui';

const GITHUB = 'https://github.com/pangy8869898/ContextBridge';

const NAV = [
  ['Why ContextBridge', '#different'],
  ['Demo', '#demo'],
  ['Develop', '#develop'],
  ['The App', '#app'],
  ['How it works', '#how'],
  ['Progress', '#status'],
] as const;

interface Screen {
  id: string;
  title: string;
  caption: string;
  src?: string;
}

const SCREENS: Screen[] = [
  {
    id: 'projects',
    title: 'Project management',
    caption: 'Create, rename, and archive local projects.',
  },
  {
    id: 'memory',
    title: 'Project memory',
    caption: 'Approved records, each labeled with its source.',
  },
  {
    id: 'session',
    title: 'Context authorization',
    caption: 'Choose an app, preview the context, activate or revoke.',
  },
  {
    id: 'apps',
    title: 'Application connections',
    caption: 'What each app supports, shown apart from whether it is running.',
  },
  {
    id: 'mcp',
    title: 'MCP integration',
    caption: 'Claude Desktop and Cursor connect through a local MCP server.',
  },
];

const PRINCIPLES = [
  ['Local-first', 'Memory stays in a SQLite file on your Mac. No cloud service is required.'],
  [
    'Project-scoped authorization',
    'Each client credential covers chosen projects, and a session must be active.',
  ],
  [
    'Model-independent',
    'Works with the AI apps you already use. No hosted model, no extra API keys.',
  ],
  [
    'Human-controlled sharing',
    'AI contributions stay drafts until you approve them. Sessions can be revoked.',
  ],
];

const IDEAS = [
  [
    'AI taste',
    'Freedom of choice',
    'Use the app and model that fit the task. Keep your subscriptions and the interfaces you know.',
  ],
  [
    'Agent memory',
    'Portable context',
    'Project memory is not locked inside one app. Authorized context travels with you.',
  ],
  [
    'Agent governance',
    'You stay in control',
    'You decide what is shared, which app receives it, and when its access ends.',
  ],
];

const VERIFIED = [
  'Native SwiftUI macOS application',
  'Local SQLite project memory',
  'MCP server and client authorization',
  'Live Claude Desktop retrieval and draft creation',
  'Live Cursor retrieval of approved Claude Desktop memory',
  'Clipboard delivery that is not treated as retrieval',
];

const IN_PROGRESS = [
  'Cursor MCP after an installed-runtime reload',
  'ChatGPT MCP and conversation reopen',
  'Automatic conversation capture',
  'Accessibility capture and composer insertion',
];

const STACK = [
  'TypeScript',
  'Node.js',
  'Swift',
  'SwiftUI',
  'SQLite FTS5',
  'Model Context Protocol',
  'Zod',
  'Vitest',
];

export default function App() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const nodes = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-text focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>

      <header
        className={`fixed inset-x-0 top-0 z-40 border-b transition-colors duration-300 ${
          scrolled ? 'border-line bg-ink/80 backdrop-blur-md' : 'border-transparent'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight"
          >
            <Logo className="h-5 w-5 text-accent" /> ContextBridge
          </a>
          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm text-muted lg:flex"
          >
            {NAV.map(([label, href]) => (
              <a key={href} href={href} className="transition hover:text-text">
                {label}
              </a>
            ))}
            <a
              href={GITHUB}
              className="inline-flex items-center gap-1.5 transition hover:text-text"
            >
              <Github size={15} aria-hidden /> GitHub
            </a>
          </nav>
          <a
            href="#demo"
            className="rounded-full bg-text px-4 py-1.5 text-sm font-medium text-ink transition hover:bg-white"
          >
            Try the Demo
          </a>
        </div>
      </header>

      <main id="content">
        <Hero />

        <section className="mx-auto max-w-6xl px-6 py-28 md:py-40">
          <p className="reveal text-sm text-accent">The great convergence</p>
          <p className="reveal mt-4 max-w-4xl text-4xl leading-[1.08] font-semibold tracking-[-0.035em] md:text-6xl">
            Your AI is interchangeable.
            <br />
            <span className="text-muted">Your project context is continuous.</span>
          </p>
          <p className="reveal mt-8 max-w-2xl text-lg leading-8 text-muted">
            AI platforms keep getting better, but each keeps its own walled-off context.
            ContextBridge breaks down those barriers: an independent, local-first context layer for
            the AI apps you already use, and a step toward a more connected AI ecosystem. It is not
            a chat platform, model aggregator, or model router. It runs no model.
          </p>
          <div className="mt-16 grid grid-cols-1 gap-10 sm:grid-cols-3">
            {IDEAS.map(([tag, title, body], i) => (
              <div
                key={tag}
                className="reveal border-t border-line pt-6"
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <p className="text-xs text-muted">{tag}</p>
                <h3 className="mt-2 text-xl font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="problem" className="mx-auto max-w-6xl px-6 pb-28 md:pb-40">
          <SectionHead label="The friction" title="Every AI starts from zero.">
            Repeated explanations, context copied by hand, decisions lost between tools. That gap is
            what slows down real work across AI apps.
          </SectionHead>
          <Problem />
        </section>

        <section id="different" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-6 py-28 md:py-40">
            <SectionHead
              label="What makes it different"
              title="Keep your apps. Share one memory."
            />
            <Different />
          </div>
        </section>

        <section id="demo" className="border-y border-line bg-raised/60">
          <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
            <SectionHead
              wide
              label="Interactive demo"
              title="What happens to my project memory when I switch AI applications?"
            >
              Choose your AI, authorize memory, transfer context, continue working. Then switch
              again, in any order. The highlighted control is always the next step.
            </SectionHead>
            <div className="mt-14">
              <Demo />
            </div>
          </div>
        </section>

        <section id="develop" className="border-b border-line">
          <div className="mx-auto max-w-6xl px-6 py-28 md:py-36">
            <SectionHead
              wide
              label="Development"
              title="Work against the real local Core."
            >
              This panel reads and writes the development SQLite store through the loopback API.
              It is separate from the simulated demo above. A disconnected Core shows no sample
              activity.
            </SectionHead>
            <div className="mt-14">
              <LiveWorkspace />
            </div>
          </div>
        </section>

        <section id="app" className="mx-auto max-w-6xl px-6 py-28 md:py-40">
          <SectionHead label="The real app" title="Built as a native macOS app.">
            A SwiftUI interface over a local Core, SQLite, and an MCP server.
          </SectionHead>
          <Screens />
        </section>

        <section id="how" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-6 py-28 md:py-40">
            <SectionHead label="How it works" title="One local layer between your AI apps." />
            <Architecture />
            <div className="mt-24 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
              {PRINCIPLES.map(([title, body], i) => (
                <div
                  key={title}
                  className="reveal border-t border-line pt-6"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  <p className="font-mono text-xs text-accent">0{i + 1}</p>
                  <h3 className="mt-3 font-medium">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="status" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-6 py-28 md:py-40">
            <SectionHead label="Progress" title="Built, tested, and in progress." />
            <div className="mt-16 grid gap-14 md:grid-cols-2">
              <div className="reveal">
                <h3 className="text-sm text-muted">Verified on a real Mac</h3>
                <ul className="mt-5 divide-y divide-line border-y border-line">
                  {VERIFIED.map((item) => (
                    <li key={item} className="flex items-start gap-3 py-4 text-base">
                      <Check size={16} className="mt-1 shrink-0 text-accent" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="reveal">
                <h3 className="text-sm text-muted">In progress</h3>
                <ul className="mt-5 divide-y divide-line border-y border-line">
                  {IN_PROGRESS.map((item) => (
                    <li key={item} className="flex items-start gap-3 py-4 text-base text-muted">
                      <span
                        className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full border border-muted"
                        aria-hidden
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="reveal mt-10 max-w-2xl text-sm leading-6 text-muted">
              Verified means observed working with a real client on a real Mac. The demo on this
              page is a browser simulation.
            </p>

            <div className="reveal mt-20 grid grid-cols-1 items-center gap-10 border-t border-line pt-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <p className="inline-flex items-center gap-2 text-xs text-muted">
                  <span className="rounded-full border border-dashed border-soft px-2 py-0.5">
                    Future direction
                  </span>
                  Agentic teams
                </p>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight">
                  Independent AIs, one shared task context.
                </h3>
                <p className="mt-3 max-w-md text-sm leading-6 text-muted">
                  Over time, separate AI systems could work from the same authorized task context
                  while each keeps its own strengths. This is a direction, not a feature:
                  ContextBridge does not run or coordinate agents today.
                </p>
              </div>
              <div className="flex flex-col items-center" aria-hidden>
                <div className="flex flex-wrap justify-center gap-2">
                  {APPS.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-soft px-3 py-1.5 text-xs text-muted"
                    >
                      <AppDot app={name} /> {name}
                    </span>
                  ))}
                </div>
                <div className="grid w-full max-w-sm grid-cols-3">
                  {APPS.map((name) => (
                    <span
                      key={name}
                      className="mx-auto h-8 w-px border-l border-dashed border-soft"
                    />
                  ))}
                </div>
                <span className="rounded-xl border border-dashed border-soft px-4 py-2.5 text-xs text-muted">
                  Shared task context
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-[1fr_1.4fr_auto]">
          <div>
            <p className="inline-flex items-center gap-2 font-semibold tracking-tight">
              <Logo className="h-5 w-5 text-accent" /> ContextBridge
            </p>
            <p className="mt-2 text-sm text-muted">Independent AI Engineering Project</p>
          </div>
          <div>
            <p className="text-xs tracking-[0.12em] text-muted uppercase">Built with</p>
            <p className="mt-2 text-sm leading-7">{STACK.join(' · ')}</p>
          </div>
          <div className="text-sm md:text-right">
            <a href={GITHUB} className="inline-flex items-center gap-1.5 hover:text-accent">
              <Github size={15} aria-hidden /> GitHub
            </a>
            <p className="mt-2 text-muted">© 2026 Yuhua Pang</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

const PROMISES = [
  'Your preferred AI.',
  'Your existing subscriptions.',
  'Your shared project memory.',
];

function Hero() {
  return (
    <section
      id="top"
      className="relative bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(138,166,255,0.09),transparent)] pt-36 md:pt-44"
    >
      <div className="mx-auto max-w-6xl px-6 text-center">
        <p className="reveal text-sm text-muted">ContextBridge for macOS</p>
        <h1 className="reveal mx-auto mt-6 max-w-6xl text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.045em] text-balance sm:text-6xl lg:text-[4.75rem]">
          Choose your AI.
          <br />
          <span className="text-muted">Take your context with you.</span>
        </h1>
        <p className="reveal mx-auto mt-8 max-w-2xl text-lg leading-8 text-muted">
          Start with ChatGPT, explore with Claude, and build with Cursor — or choose any supported
          AI application that fits your workflow. ContextBridge is designed to carry your authorized
          project memory across applications without changing how you use AI.
        </p>
        <div className="reveal mt-10 flex flex-wrap justify-center gap-3">
          <a
            href="#demo"
            className="inline-flex items-center gap-2 rounded-full bg-text px-6 py-3 text-sm font-medium text-ink transition hover:bg-white"
          >
            Try the Demo <ArrowRight size={16} aria-hidden />
          </a>
          <a
            href="#app"
            className="rounded-full border border-line px-6 py-3 text-sm font-medium transition hover:border-soft hover:bg-white/[0.03]"
          >
            View the App
          </a>
        </div>
        <ul className="reveal mx-auto mt-14 flex max-w-3xl flex-col items-center gap-2 text-base font-medium sm:flex-row sm:justify-center sm:gap-0 sm:divide-x sm:divide-line">
          {PROMISES.map((item) => (
            <li key={item} className="sm:px-6">
              {item}
            </li>
          ))}
        </ul>
      </div>
      <Chooser />
      <div className="pb-4" />
    </section>
  );
}

function Different() {
  return (
    <div className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-2">
      <figure className="reveal rounded-3xl border border-line bg-raised p-6 md:p-8">
        <figcaption>
          <p className="text-xs tracking-[0.14em] text-muted uppercase">Traditional AI platforms</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">One interface. Its models.</p>
        </figcaption>
        <div className="mt-10">
          <MacWindow title="One AI platform">
            <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] gap-4 p-4">
              <div>
                <p className="text-[10px] tracking-[0.12em] text-muted uppercase">
                  Models offered here
                </p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {['Model A', 'Model B', 'Model C'].map((model, i) => (
                    <li
                      key={model}
                      className={`rounded-lg px-2.5 py-1.5 ${i === 0 ? 'bg-white/[0.08] text-text' : 'text-muted'}`}
                    >
                      {model}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2 rounded-xl border border-line bg-raised p-3" aria-hidden>
                <div className="ml-auto h-5 w-3/4 rounded-lg bg-soft" />
                <div className="h-1.5 w-full rounded bg-line" />
                <div className="h-1.5 w-4/5 rounded bg-line" />
                <div className="h-1.5 w-3/5 rounded bg-line" />
                <div className="h-1.5 w-4/5 rounded bg-line" />
              </div>
            </div>
          </MacWindow>
        </div>
        <p className="mt-8 text-sm leading-6 text-muted">
          You work inside a centralized interface and choose from the models that platform provides.
        </p>
      </figure>

      <figure
        className="reveal rounded-3xl border border-accent/25 bg-raised p-6 md:p-8"
        style={{ transitionDelay: '120ms' }}
      >
        <figcaption>
          <p className="text-xs tracking-[0.14em] text-accent uppercase">ContextBridge</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            Your apps. One memory underneath.
          </p>
        </figcaption>
        <div className="mt-10">
          <div className="grid grid-cols-3 gap-3">
            {APPS.map((name) => (
              <div key={name} className="rounded-xl border border-line bg-panel">
                <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
                  <AppDot app={name} />
                  <span className="truncate text-[11px]">{name}</span>
                </div>
                <ul className="space-y-1 px-3 py-2.5 text-[10px] leading-4 text-muted">
                  <li>Your subscription</li>
                  <li>Your models</li>
                  <li>Its own interface</li>
                </ul>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3" aria-hidden>
            {APPS.map((name) => (
              <span key={name} className="drop relative mx-auto h-9 w-px bg-line" />
            ))}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/30 bg-panel px-4 py-3.5 text-xs">
            <span className="text-text">Shared project memory</span>
            <span className="text-muted">Controlled by you</span>
          </div>
        </div>
        <p className="mt-8 text-sm leading-6 text-muted">
          Keep your apps, subscriptions, preferred models, and familiar interfaces. ContextBridge
          adds a shared, user-controlled project memory layer.
        </p>
      </figure>

      <p className="reveal text-sm text-muted lg:col-span-2">
        Not a chat platform. Not a model aggregator. Not a model router. ContextBridge manages
        context, not model inference or model selection.
      </p>
    </div>
  );
}

function Problem() {
  return (
    <div className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-2">
      <figure className="reveal rounded-3xl border border-line bg-raised p-6 md:p-8">
        <figcaption>
          <p className="text-xs tracking-[0.14em] text-muted uppercase">Before</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            Same project. Explained three times.
          </p>
        </figcaption>
        <div className="mt-10 grid grid-cols-3 gap-3">
          {APPS.map((name, i) => (
            <div key={name} className="rounded-xl border border-line bg-panel">
              <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
                <AppDot app={name} />
                <span className="truncate text-[11px] text-muted">{name}</span>
              </div>
              <div className="space-y-2 p-3">
                <div className="rounded-lg bg-soft px-2.5 py-2 text-[11px] leading-4">
                  I’m building an AI research assistant…
                </div>
                <div className="h-1.5 w-4/5 rounded bg-line" />
                <div className="h-1.5 w-3/5 rounded bg-line" />
                <p className={`pt-1 text-[10px] ${i > 0 ? 'text-claude' : 'text-muted'}`}>
                  {i > 0 ? 'Pasted again' : 'First explanation'}
                </p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm leading-6 text-muted">
          Each app keeps its own history. Decisions made in one never reach the others.
        </p>
      </figure>

      <figure
        className="reveal rounded-3xl border border-accent/25 bg-raised p-6 md:p-8"
        style={{ transitionDelay: '120ms' }}
      >
        <figcaption>
          <p className="text-xs tracking-[0.14em] text-accent uppercase">With ContextBridge</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">
            One memory. Shared when you choose.
          </p>
        </figcaption>
        <div className="mt-10">
          <div className="grid grid-cols-3 gap-3">
            {APPS.map((name) => (
              <div
                key={name}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-panel px-2 py-2.5 text-[11px] text-muted"
              >
                <AppDot app={name} />
                <span className="truncate">{name}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3" aria-hidden>
            {APPS.map((name) => (
              <span key={name} className="drop relative mx-auto h-9 w-px bg-line" />
            ))}
          </div>
          <div className="rounded-xl border border-accent/30 bg-panel p-4">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>AI Research Assistant</span>
              <span>2 approved</span>
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <p className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2">
                <AppDot app="ChatGPT" /> Retrieval, citations, summaries
              </p>
              <p className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2">
                <AppDot app="Claude Desktop" /> Source verification
              </p>
            </div>
          </div>
        </div>
        <p className="mt-8 text-sm leading-6 text-muted">
          Write it once. Each app reads only what you authorize for it.
        </p>
      </figure>
    </div>
  );
}

function Screens() {
  const [open, setOpen] = useState<Screen | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const [first, ...rest] = SCREENS;

  return (
    <>
      <div className="mt-16 space-y-6">
        <ScreenFrame screen={first!} large onOpen={setOpen} />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {rest.map((screen) => (
            <ScreenFrame key={screen.id} screen={screen} onOpen={setOpen} />
          ))}
        </div>
      </div>
      <p className="reveal mt-8 text-sm text-muted">
        These frames are placeholders until sanitized screenshots of the native app are added. They
        are not reconstructions of its interface.
      </p>

      {open?.src ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
          onClick={() => setOpen(null)}
        >
          <button
            type="button"
            className="absolute top-5 right-5 rounded-full border border-line p-2 text-muted hover:text-text"
            onClick={() => setOpen(null)}
            aria-label="Close"
          >
            <X size={18} />
          </button>
          <img src={open.src} alt={open.title} className="max-h-full max-w-full rounded-xl" />
        </div>
      ) : null}
    </>
  );
}

function ScreenFrame({
  screen,
  large = false,
  onOpen,
}: {
  screen: Screen;
  large?: boolean;
  onOpen: (s: Screen) => void;
}) {
  return (
    <figure className="reveal">
      <MacWindow title={`ContextBridge — ${screen.title}`}>
        {screen.src ? (
          <button
            type="button"
            className="block w-full cursor-zoom-in"
            onClick={() => onOpen(screen)}
          >
            <img src={screen.src} alt={screen.title} loading="lazy" className="w-full" />
          </button>
        ) : (
          <div
            className={`placeholder-grid flex flex-col items-center justify-center text-center ${
              large ? 'aspect-[16/8]' : 'aspect-[16/10]'
            }`}
          >
            <p className="text-[11px] tracking-[0.14em] text-muted uppercase">
              Screenshot placeholder
            </p>
            <p className={`mt-2 font-medium ${large ? 'text-2xl' : 'text-lg'}`}>{screen.title}</p>
            <p className="mt-2 font-mono text-[11px] text-muted">screenshots/{screen.id}.png</p>
          </div>
        )}
      </MacWindow>
      <figcaption className="mt-4 text-sm leading-6 text-muted">
        <span className="font-medium text-text">{screen.title}.</span> {screen.caption}
      </figcaption>
    </figure>
  );
}
