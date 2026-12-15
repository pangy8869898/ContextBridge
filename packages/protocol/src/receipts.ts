/**
 * Verification states.
 *
 * A transfer is one confirmed choice of destination for one immutable packet.
 * A receipt is evidence of one check on that transfer. Several receipts can
 * hang off one transfer. Concord's migration 013 is the design reference for
 * keeping "handed to a harness" distinct from "the agent was shown it": this
 * table never records that a model saw, accepted, or finished the work.
 * No Concord source is copied.
 */
export const TRANSFER_STATES = [
  'prepared',
  'confirmed',
  'file_written',
  'failed',
  'cancelled',
] as const;

export type TransferState = (typeof TRANSFER_STATES)[number];

export const RECEIPT_CHECKS = [
  'transfer_prepared',
  'transfer_confirmed',
  'file_written',
  'file_integrity_verified',
  'path_confined',
  'gitignore_present',
  'user_accepted_git_risk',
  'user_kept_secret',
  'privacy_reviewed',
  'stale_warning_shown',
  'composer_insertion_attempted',
  'composer_text_verified',
  'composer_partially_verified',
  'destination_override',
  'reply_parent_linked',
  'user_marked_submitted',
  'client_read_approved',
  'transfer_failed',
] as const;

export type ReceiptCheck = (typeof RECEIPT_CHECKS)[number];

export const RECEIPT_RESULTS = ['pass', 'fail'] as const;

export type ReceiptResult = (typeof RECEIPT_RESULTS)[number];

export interface ReceiptMeaning {
  /** What a pass is evidence of. */
  pass: string;
  /** What even a pass must not be reported as. */
  not: string;
}

export const RECEIPT_MEANINGS: Record<ReceiptCheck, ReceiptMeaning> = {
  transfer_prepared: {
    pass: 'A destination client and a project root were recorded for this packet.',
    not: 'This does not mean the person confirmed the transfer, or that any file was written.',
  },
  transfer_confirmed: {
    pass: 'The person explicitly confirmed this destination, packet, and root.',
    not: 'This does not mean the file was written, or that the destination application was started.',
  },
  file_written: {
    pass: 'The envelope bytes were linked into the exchange path.',
    not: 'This does not mean the bytes were verified, or that a coding agent has opened the file.',
  },
  file_integrity_verified: {
    pass: 'The bytes read back from the exchange file match canonical_sha256.',
    not: 'This does not mean a coding agent has read the file, accepted the task, or finished it.',
  },
  path_confined: {
    pass: 'The exchange path resolved inside the confirmed root and was not a symlink.',
    not: 'This does not mean the coding agent will only read that file.',
  },
  gitignore_present: {
    pass: 'The project .gitignore contains a .contextbridge entry, or the root is not a Git checkout.',
    not: 'This does not mean a later force-add is impossible, or that a future git init is covered.',
  },
  user_accepted_git_risk: {
    pass: 'The person explicitly accepted writing into a Git checkout that does not ignore .contextbridge/.',
    not: 'This does not mean the file is ignored.',
  },
  user_kept_secret: {
    pass: 'The person reviewed scanner findings and chose to transfer the text anyway.',
    not: 'This does not mean the text has no secrets. The receipt stores categories, not the matched text.',
  },
  privacy_reviewed: {
    pass: 'The scanner ran on the packet text before confirm.',
    not: 'This does not mean the scan guarantees the absence of secrets.',
  },
  stale_warning_shown: {
    pass: 'The packet already had a child, and the person confirmed they still want this packet.',
    not: 'This does not mean the export used the child. The named packet is the one that was written.',
  },
  composer_insertion_attempted: {
    pass: 'An insertion function ran against a composer element.',
    not: 'This does not mean the inserted text was verified, or that the person pressed Send.',
  },
  composer_text_verified: {
    pass: 'The composer text contained the full inserted string after the attempt.',
    not: 'This does not mean the person pressed Send, or that the destination stored the message.',
  },
  composer_partially_verified: {
    pass: 'The composer text contained the first 30 characters of the insert and did not contain the full string.',
    not: 'This does not mean the full text arrived, or that the person pressed Send.',
  },
  destination_override: {
    pass: 'The person explicitly allowed a tab URL that differed from the stored session URL.',
    not: 'This does not mean the host check was skipped. The host must still be chatgpt.com or chat.openai.com.',
  },
  reply_parent_linked: {
    pass: 'An imported reply names this parent packet id and its envelope hash matches its body.',
    not: 'This does not mean the reply is a correct solution, or that the parent packet changed.',
  },
  user_marked_submitted: {
    pass: 'The person said they submitted in the destination application.',
    not: 'This does not mean ContextBridge observed the submit, a model acceptance, or task completion.',
  },
  client_read_approved: {
    pass: 'The person approved this client to read this packet.',
    not: 'This does not mean the client has retrieved the packet, a file was written, or any message was submitted.',
  },
  transfer_failed: {
    pass: 'This check is not recorded as a pass.',
    not: 'This does not mean a model rejected the work.',
  },
};

export function isTransferState(value: string): value is TransferState {
  return (TRANSFER_STATES as readonly string[]).includes(value);
}

export function isReceiptCheck(value: string): value is ReceiptCheck {
  return (RECEIPT_CHECKS as readonly string[]).includes(value);
}
