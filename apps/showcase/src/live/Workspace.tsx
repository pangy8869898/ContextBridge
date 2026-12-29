import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { MacWindow } from '../ui';
import {
  liveGet,
  livePost,
  LiveApiError,
  type Handoff,
  type Health,
  type LocalGrant,
  type McpActivity,
  type MemoryRecord,
  type Project,
} from './api';

const CLIENTS = [
  { id: 'cursor', name: 'Cursor' },
  { id: 'chatgpt', name: 'Codex' },
] as const;

export function LiveWorkspace() {
  const [health, setHealth] = useState<Health | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [autoShare, setAutoShare] = useState(false);
  const [approved, setApproved] = useState<MemoryRecord[]>([]);
  const [drafts, setDrafts] = useState<MemoryRecord[]>([]);
  const [grants, setGrants] = useState<LocalGrant[]>([]);
  const [activity, setActivity] = useState<McpActivity[]>([]);
  const [handoffs, setHandoffs] = useState<Handoff[]>([]);
  const [handoffText, setHandoffText] = useState('');
  const [resultText, setResultText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const refreshTurn = useRef(0);

  const project = projects.find((item) => item.id === projectId) ?? null;
  const records = useMemo(
    () =>
      [...approved, ...drafts].sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt)),
    [approved, drafts],
  );

  const refresh = useCallback(async () => {
    const turn = ++refreshTurn.current;
    try {
      const nextHealth = await liveGet<Health>('/api/v1/health');
      if (turn !== refreshTurn.current) return;
      setHealth(nextHealth);
      setOffline(null);
      const [nextProjects, nextGrants] = await Promise.all([
        liveGet<Project[]>('/api/v1/projects'),
        liveGet<LocalGrant[]>('/api/v1/local-mcp'),
      ]);
      if (turn !== refreshTurn.current) return;
      const open = nextProjects.filter((item) => !item.archivedAt);
      setProjects(open);
      setGrants(nextGrants);
      const selected = open.find((item) => item.id === projectId) ?? open[0];
      if (!selected) {
        setProjectId('');
        setApproved([]);
        setDrafts([]);
        setActivity([]);
        setHandoffs([]);
        return;
      }
      if (selected.id !== projectId) setProjectId(selected.id);
      const base = `/api/v1/projects/${encodeURIComponent(selected.id)}`;
      const search = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
      const [sharing, nextApproved, nextDrafts, nextActivity, nextHandoffs] = await Promise.all([
        liveGet<{ autoShare: boolean }>(`${base}/shared-memory`),
        liveGet<MemoryRecord[]>(`${base}/memory?status=approved${search}`),
        liveGet<MemoryRecord[]>(`${base}/memory?status=draft${search}`),
        liveGet<McpActivity[]>(`${base}/mcp-activity`),
        liveGet<Handoff[]>(`${base}/handoffs`),
      ]);
      if (turn !== refreshTurn.current) return;
      setAutoShare(sharing.autoShare);
      setApproved(nextApproved);
      setDrafts(nextDrafts);
      setActivity(nextActivity);
      setHandoffs(nextHandoffs);
    } catch (error) {
      if (turn !== refreshTurn.current) return;
      setHealth(null);
      setOffline(error instanceof Error ? error.message : 'The local Core is not reachable.');
    }
  }, [projectId, query]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await action();
      await refresh();
    } catch (error) {
      setNotice(error instanceof LiveApiError ? error.message : 'The request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function createProject(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next) return;
    await run(async () => {
      const created = await livePost<Project>('/api/v1/projects', { name: next });
      setName('');
      setProjectId(created.id);
      setNotice(`Created project “${created.name}”.`);
    });
  }

  return (
    <MacWindow title="ContextBridge development · live Core">
      <div className="grid min-h-[36rem] lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="border-b border-line p-4 lg:border-r lg:border-b-0">
          <StatusLine health={health} offline={offline} />
          <form className="mt-4 flex gap-2" onSubmit={(event) => void createProject(event)}>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="New project"
              aria-label="New project name"
              className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || Boolean(offline)}
              className="rounded-lg bg-text px-3 py-2 text-sm font-medium text-ink disabled:opacity-40"
            >
              Create
            </button>
          </form>
          <ul className="mt-4 space-y-1">
            {projects.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setProjectId(item.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                    item.id === projectId ? 'bg-white/8 text-text' : 'text-muted hover:bg-white/4'
                  }`}
                >
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <div className="p-5">
          {offline ? (
            <p className="text-sm leading-6 text-muted">
              Live development data is unavailable. {offline} Simulated demo records are not shown
              here.
            </p>
          ) : !project ? (
            <p className="text-sm text-muted">Create a project to start using the live Core.</p>
          ) : (
            <div className="space-y-8">
              <header>
                <h3 className="text-xl font-semibold">{project.name}</h3>
                <p className="mt-1 font-mono text-xs text-dim">{project.id}</p>
              </header>
              {notice ? <p className="text-sm text-accent">{notice}</p> : null}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-sm font-medium">Local MCP access</h4>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await livePost(`/api/v1/projects/${project.id}/shared-memory`, {
                          autoShare: !autoShare,
                          confirm: true,
                        });
                      })
                    }
                    className="rounded-full border border-line px-3 py-1 text-xs"
                  >
                    Auto-share {autoShare ? 'on' : 'off'}
                  </button>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Access granted means a credential can use this project. It does not mean Cursor or
                  Codex is running, or that a model retrieved the memory.
                </p>
                <ul className="mt-4 divide-y divide-line border-y border-line">
                  {CLIENTS.map((client) => {
                    const grant = grants.find((item) => item.clientId === client.id);
                    const granted = Boolean(grant?.projectIds.includes(project.id));
                    const seen = activity.find((item) => item.clientId === client.id);
                    return (
                      <li key={client.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <span className="w-16 font-medium">{client.name}</span>
                        <span className={granted ? 'text-accent' : 'text-muted'}>
                          {granted ? 'Access granted' : 'Access revoked'}
                        </span>
                        <span className="text-muted">
                          {seen?.lastReadAt || seen?.lastWriteAt
                            ? [
                                seen.lastReadAt ? `Last read ${formatTime(seen.lastReadAt)}` : null,
                                seen.lastWriteAt
                                  ? `Last saved ${formatTime(seen.lastWriteAt)}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : 'No MCP memory activity yet'}
                        </span>
                        <button
                          type="button"
                          disabled={busy || !grant}
                          className="ml-auto rounded-full border border-line px-3 py-1 text-xs disabled:opacity-40"
                          onClick={() =>
                            void run(async () => {
                              if (!grant) return;
                              await livePost(
                                `/api/v1/mcp-clients/${grant.id}/${granted ? 'revoke-project' : 'grant-project'}`,
                                {
                                  projectId: project.id,
                                  localClient: client.id,
                                  confirm: true,
                                },
                              );
                            })
                          }
                        >
                          {granted ? 'Revoke' : 'Grant'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-sm font-medium">Project memory</h4>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search memory"
                    aria-label="Search memory"
                    className="rounded-lg border border-line bg-ink px-3 py-1.5 text-sm"
                  />
                </div>
                <form
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const text = note.trim();
                    if (!text) return;
                    void run(async () => {
                      const saved = await livePost<{ authorizationStatus: string }>(
                        `/api/v1/projects/${project.id}/notes`,
                        { clientId: 'cursor', text, confirm: true },
                      );
                      setNote('');
                      setNotice(
                        saved.authorizationStatus === 'approved'
                          ? 'Memory saved and shared.'
                          : 'Memory saved as a draft.',
                      );
                    });
                  }}
                >
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="What should this project remember?"
                    aria-label="New memory"
                    className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-text px-3 py-2 text-sm font-medium text-ink"
                  >
                    {autoShare ? 'Save and share' : 'Save draft'}
                  </button>
                </form>
                <ul className="mt-4 space-y-3">
                  {records.length === 0 ? (
                    <li className="text-sm text-muted">
                      {query ? 'No matching memories.' : 'No memories in this project yet.'}
                    </li>
                  ) : (
                    records.map((record) => (
                      <li key={record.id} className="rounded-xl border border-line p-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span>{labelClient(record.sourceClient)}</span>
                          <span>
                            {record.authorizationStatus === 'draft'
                              ? 'Draft'
                              : autoShare
                                ? 'Shared'
                                : 'Approved'}
                          </span>
                          <span>{formatTime(record.capturedAt)}</span>
                          {record.authorizationStatus === 'draft' ? (
                            <button
                              type="button"
                              className="ml-auto rounded-full border border-line px-2 py-0.5"
                              onClick={() =>
                                void run(async () => {
                                  await livePost(`/api/v1/memory/messages/${record.id}/approve`, {});
                                })
                              }
                            >
                              Approve
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-2 text-sm leading-6">{record.text}</p>
                      </li>
                    ))
                  )}
                </ul>
              </section>
              <section>
                <h4 className="text-sm font-medium">Handoffs</h4>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Saving a handoff records selected text for one destination. It does not start an
                  application or press Send.
                </p>
                <form
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const text = handoffText.trim();
                    if (!text) return;
                    void run(async () => {
                      await livePost('/api/v1/handoffs', {
                        projectId: project.id,
                        sourceClient: 'chatgpt',
                        destinationClient: 'cursor',
                        text,
                        confirm: true,
                      });
                      setHandoffText('');
                    });
                  }}
                >
                  <input
                    value={handoffText}
                    onChange={(event) => setHandoffText(event.target.value)}
                    placeholder="Task text for Cursor"
                    aria-label="Handoff text"
                    className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg border border-line px-3 py-2 text-sm"
                  >
                    Create handoff
                  </button>
                </form>
                <ul className="mt-4 space-y-3">
                  {handoffs.length === 0 ? (
                    <li className="text-sm text-muted">No handoffs for this project.</li>
                  ) : (
                    handoffs.map((handoff) => (
                      <li key={handoff.id} className="rounded-xl border border-line p-3 text-sm">
                        <p className="text-xs text-muted">
                          {labelClient(handoff.sourceClient)} → {labelClient(handoff.destinationClient)}{' '}
                          · {handoff.lifecycle} · result {handoff.resultStatus}
                        </p>
                        <p className="mt-2 leading-6">{handoff.text}</p>
                        {handoff.resultText ? (
                          <div className="mt-2">
                            <p className="text-muted">Result: {handoff.resultText}</p>
                            {handoff.resultStatus === 'draft' ? (
                              <button
                                type="button"
                                className="mt-2 rounded-full border border-line px-3 py-1 text-xs"
                                onClick={() =>
                                  void run(async () => {
                                    await livePost(`/api/v1/handoffs/${handoff.id}/result/approve`, {});
                                  })
                                }
                              >
                                Approve result
                              </button>
                            ) : null}
                          </div>
                        ) : handoff.sourceClient === 'chatgpt' &&
                          handoff.destinationClient === 'cursor' ? (
                          <form
                            className="mt-3 flex gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const text = resultText.trim();
                              if (!text) return;
                              void run(async () => {
                                await livePost(`/api/v1/handoffs/${handoff.id}/result`, {
                                  text,
                                  confirm: true,
                                });
                                setResultText('');
                              });
                            }}
                          >
                            <input
                              value={resultText}
                              onChange={(event) => setResultText(event.target.value)}
                              placeholder="Record a Cursor result draft"
                              aria-label="Handoff result"
                              className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-1.5 text-sm"
                            />
                            <button type="submit" className="rounded-lg border border-line px-3 py-1.5">
                              Save result
                            </button>
                          </form>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
              </section>
            </div>
          )}
        </div>
      </div>
    </MacWindow>
  );
}

function StatusLine({ health, offline }: { health: Health | null; offline: string | null }) {
  if (offline || !health) {
    return <p className="text-xs text-muted">Core disconnected</p>;
  }
  return (
    <p className="text-xs text-accent">
      Core connected · schema {health.migration ?? 'unknown'}
    </p>
  );
}

function labelClient(clientId: string) {
  if (clientId === 'chatgpt') return 'Codex';
  if (clientId === 'cursor') return 'Cursor';
  return clientId;
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString();
}
