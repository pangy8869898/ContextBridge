import type { ReactNode } from 'react';

export type AppName = 'ChatGPT' | 'Claude Desktop' | 'Cursor';

export const APPS: AppName[] = ['ChatGPT', 'Claude Desktop', 'Cursor'];

const DOT: Record<AppName, string> = {
  ChatGPT: 'bg-chatgpt',
  'Claude Desktop': 'bg-claude',
  Cursor: 'bg-cursor',
};

export function AppDot({ app, className = '' }: { app: AppName; className?: string }) {
  return <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT[app]} ${className}`} />;
}

export function MacWindow({
  title,
  children,
  className = '',
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_40px_100px_-50px_rgba(0,0,0,0.9)] ${className}`}
    >
      <div className="flex h-10 items-center border-b border-line px-4">
        <span className="flex gap-2" aria-hidden>
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]/85" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]/85" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]/85" />
        </span>
        <div className="min-w-0 flex-1 truncate pr-14 text-center text-xs text-muted">{title}</div>
      </div>
      {children}
    </div>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 22 22" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="8" cy="11" r="5" />
      <circle cx="14" cy="11" r="5" />
    </svg>
  );
}

export function SectionHead({
  label,
  title,
  children,
  wide = false,
}: {
  label: string;
  title: ReactNode;
  children?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`reveal ${wide ? 'max-w-4xl' : 'max-w-3xl'}`}>
      <p className="text-sm text-accent">{label}</p>
      <h2
        className={`mt-4 text-4xl font-semibold tracking-[-0.03em] text-balance md:leading-[1.05] ${
          wide ? 'md:text-[3.5rem]' : 'md:text-6xl'
        }`}
      >
        {title}
      </h2>
      {children ? <p className="mt-6 max-w-xl text-lg leading-8 text-muted">{children}</p> : null}
    </div>
  );
}
