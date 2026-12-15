/**
 * Chrome extension execution worlds, recorded so the experiment does not
 * pretend an isolated script can see page JavaScript globals.
 * This module does not call Chrome APIs.
 */
export const EXECUTION_WORLDS = {
  ISOLATED: {
    canReadPageGlobals: false,
    canReadDom: true,
    receivesCoreToken: false,
    note: 'DOM fallback can run here. window.__NEXT_DATA__ on the page is not visible. The Core token must not be placed here either if the script can be inspected with the page, and it must never be sent to the page.',
  },
  MAIN: {
    canReadPageGlobals: true,
    canReadDom: true,
    receivesCoreToken: false,
    note: 'State extraction has to run here to see page globals. Do not pass the Core token, pairing code, or any credential into MAIN.',
  },
} as const;

export function manualPasteFallback(text: string): { text: string; instruction: string } {
  return {
    text,
    instruction:
      'Copy this text into the composer yourself. ContextBridge will not press Send. Use this when insertion cannot be verified.',
  };
}
