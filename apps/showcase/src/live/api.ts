export class LiveApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function liveGet<T>(path: string): Promise<T> {
  return liveRequest<T>(path);
}

export async function livePost<T>(path: string, body: unknown): Promise<T> {
  return liveRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

async function liveRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new LiveApiError('The local development Core is not reachable.', 0);
  }
  const payload = (await response.json().catch(() => null)) as
    | T
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? (payload.error?.message ?? `Request failed (${response.status}).`)
        : `Request failed (${response.status}).`;
    throw new LiveApiError(message, response.status);
  }
  return payload as T;
}

export interface Health {
  status: string;
  protocol?: string;
  bind?: string;
  migration?: number;
}

export interface Project {
  id: string;
  name: string;
  archivedAt: string | null;
}

export interface MemoryRecord {
  id: string;
  projectId: string;
  sourceClient: string;
  sourceModel: string | null;
  text: string;
  captureMethod: string;
  capturedAt: string;
  authorizationStatus: 'draft' | 'approved' | 'packet';
}

export interface LocalGrant {
  id: string;
  clientId: string;
  projectIds: string[];
}

export interface McpActivity {
  clientId: string;
  lastReadAt: string | null;
  lastWriteAt: string | null;
}

export interface Handoff {
  id: string;
  taskId: string;
  projectId: string;
  sourceClient: string;
  destinationClient: string;
  text: string;
  lifecycle: string;
  resultStatus: string;
  resultText: string | null;
  createdAt: string;
}
