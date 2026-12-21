/**
 * Original completed-message rule for the workspace study.
 * A streaming assistant turn is ignored. Exact text is kept only after completion.
 */

export function captureCompletedTurn(turn) {
  if (!turn || typeof turn.text !== 'string' || turn.text.length === 0) {
    return { stored: false, reason: 'empty' };
  }
  if (turn.role === 'assistant' && turn.streaming === true) {
    return { stored: false, reason: 'unfinished-response' };
  }
  if (turn.authorized !== true) {
    return { stored: false, reason: 'not-authorized' };
  }
  if (!turn.conversationId) {
    return { stored: false, reason: 'conversation-identity-missing' };
  }
  return {
    stored: true,
    role: turn.role,
    text: turn.text,
    conversationId: turn.conversationId,
    status: 'draft',
  };
}

export function dedupeKey(projectId, clientId, role, text) {
  return `${projectId}\n${clientId}\n${role}\n${text}`;
}
