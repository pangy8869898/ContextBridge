export const CLIENT_IDS = ['chatgpt', 'claude-code', 'codex', 'cursor', 'grok', 'claude-desktop'] as const;

export type ClientId = (typeof CLIENT_IDS)[number];

export interface ClientRecord {
  id: ClientId;
  kind: 'browser' | 'coding-agent' | 'desktop-app';
  /** The adapter can read a page the person already has open, after they click capture. */
  capture_page: boolean;
  /** The adapter can append into a composer. It cannot press Send. */
  insert_composer: boolean;
  /** A file copy is a meaningful handoff for this client in this release. */
  read_packet_file: boolean;
  /** The person can ask that client to write a reply envelope. The Core does not. */
  write_reply_file: boolean;
  /** A skill or extension ships in this repository. False throughout Phase 1. */
  adapter_shipped: boolean;
}

/**
 * Static client list. Nothing on disk is probed to build this.
 * Flags describe a future adapter. They do not authorize the Core to use them.
 */
export const CLIENTS: readonly ClientRecord[] = [
  {
    id: 'chatgpt',
    kind: 'browser',
    capture_page: true,
    insert_composer: true,
    read_packet_file: true,
    write_reply_file: false,
    adapter_shipped: false,
  },
  {
    id: 'claude-code',
    kind: 'coding-agent',
    capture_page: false,
    insert_composer: false,
    read_packet_file: true,
    write_reply_file: true,
    adapter_shipped: false,
  },
  {
    id: 'codex',
    kind: 'coding-agent',
    capture_page: false,
    insert_composer: false,
    read_packet_file: true,
    write_reply_file: true,
    adapter_shipped: false,
  },
  {
    id: 'cursor',
    kind: 'coding-agent',
    capture_page: false,
    insert_composer: false,
    read_packet_file: true,
    write_reply_file: true,
    adapter_shipped: false,
  },
  {
    id: 'grok',
    kind: 'coding-agent',
    capture_page: false,
    insert_composer: false,
    read_packet_file: false,
    write_reply_file: false,
    adapter_shipped: false,
  },
  {
    id: 'claude-desktop',
    kind: 'desktop-app',
    capture_page: false,
    insert_composer: false,
    read_packet_file: false,
    write_reply_file: false,
    adapter_shipped: false,
  },
];

export function clientById(id: string): ClientRecord | undefined {
  return CLIENTS.find((client) => client.id === id);
}

/** File handoff. Grok and Claude Desktop are listed and are not file destinations. */
export function supportsFileExport(id: string): boolean {
  return clientById(id)?.read_packet_file === true;
}
