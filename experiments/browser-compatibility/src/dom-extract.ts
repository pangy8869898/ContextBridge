/**
 * DOM fallback for the browser experiment.
 *
 * The attribute `data-message-author-role` is the role marker ChatArchive used
 * in its `role-attributes` strategy. This fixture path does not prove that a
 * live ChatGPT page still exposes it. A DOM reading is a page reading, not a
 * server history.
 */

export interface DomMessage {
  author: 'You' | 'ChatGPT' | 'unknown';
  role: 'user' | 'assistant' | 'unknown';
  content: string;
  strategy: 'dom-role';
}

export interface DomExtraction {
  source: 'dom';
  strategyId: 'dom-role';
  messages: DomMessage[];
  notice: string;
}

export function extractDomMessages(documentObject: Document): DomExtraction {
  const nodes = Array.from(documentObject.querySelectorAll('[data-message-author-role]'));
  const messages: DomMessage[] = nodes.map((node) => {
    const role = node.getAttribute('data-message-author-role') ?? '';
    const content = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (role === 'user') return { author: 'You', role: 'user', content, strategy: 'dom-role' };
    if (role === 'assistant')
      return { author: 'ChatGPT', role: 'assistant', content, strategy: 'dom-role' };
    return { author: 'unknown', role: 'unknown', content, strategy: 'dom-role' };
  });
  return {
    source: 'dom',
    strategyId: 'dom-role',
    messages: messages.filter((message) => message.content.length > 0),
    notice:
      'DOM extraction reads the open page. It is not a full server history, and these selectors have not been checked against a live ChatGPT tab.',
  };
}
