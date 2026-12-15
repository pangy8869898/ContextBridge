# Browser compatibility experiment

This directory is not imported by the Core. It is a place to check ChatGPT capture and composer insertion before any of that code is allowed into the extension.

Nothing here calls `/backend-api` or any other private ChatGPT endpoint. Nothing here reads cookies or account tokens. Nothing here presses Send.

## What is implemented

- State extraction ported from ChatArchive at commit `23e30fc`, including the depth cap of 14. A walk that stops early sets `hitDepthLimit` and a notice. Only the listed messages are available.
- A DOM fallback that reads `[data-message-author-role]` from a synthetic fixture. That attribute comes from ChatArchive's role strategy. It has not been checked on a live ChatGPT page.
- Composer insertion ported from AI Relay at commit `1172237`. It appends, it does not synthesize keyboard events, and a successful result means the composer contained the first 30 characters of the insert.
- A note on Chrome execution worlds: page globals such as `window.__NEXT_DATA__` are visible in the MAIN world and not in the ISOLATED world. The DOM is visible in both. The Core token must not be placed in either world for page JavaScript to read, and it must not be passed into MAIN.

## What a live check still has to show

On 2026-12-15 the logged-out `https://chatgpt.com/` homepage was opened. It showed a Log in button, one `textarea` whose id was `mobile-composer-prompt`, no `[data-message-author-role]` nodes, no `script#__NEXT_DATA__`, and no `window.__NEXT_DATA__`. No conversation was open, nothing was typed, and Send was not pressed. That look does not verify conversation extraction.

These tests use fixtures and jsdom. They do not sign in to ChatGPT.

To check a real tab:

1. Open a ChatGPT conversation you are willing to inspect.
2. In the page DevTools console (that console runs in the page's world, which is the relevant one for `window.__NEXT_DATA__`), see whether conversation text is present on `window.__NEXT_DATA__` or in a `script#__NEXT_DATA__` tag. Do not paste cookies, `Authorization` headers, or session tokens into the console.
3. If neither source lists the messages you can see, this extractor is unproven for that page. Do not treat the fixture tests as a substitute.
4. Composer insertion is still manual until an unpacked extension exists. The fallback is to copy the Markdown or the packet text yourself. Do not expect this repository to press Send.

Record the page URL shape (not the account), whether state extraction listed the messages, whether the depth notice appeared, and whether a draft already in the composer survived an append. A missing message list stops the browser hop. It does not affect the file handoff, which does not use this directory.

## Unpacked check extension

`extension/` is a Manifest V3 popup for a live tab. It is not part of the Core, it is not loaded by the dashboard, and it does not hold the Core token. Fixture tests do not mark this extension as verified.

1. Open Chrome and go to `chrome://extensions`.
2. Turn on Developer mode.
3. Choose Load unpacked and select `experiments/browser-compatibility/extension`.
4. Open one ChatGPT conversation you are willing to inspect. Include a code block and, if you can, a Chinese sentence.
5. Leave a few words in the composer so a later manual append can be compared. Do not press Send.
6. Click the extension button, then Check this tab.
7. Write down the URL shape, the DOM count and roles, whether `hasNextDataGlobal` or `hasNextDataScript` is true, and `stateMessages`. If both state fields are false or `stateMessages` is 0 while you can see messages, page-state extraction is not confirmed for that page.
8. Do not paste cookies, `Authorization` headers, or the ContextBridge token into the popup. The popup does not ask for them.

## Signed-in checks that are still manual

These checks are not implemented here and were not run. Do not call a private backend, and do not copy cookies or account tokens into this repository.

ChatGPT: sign in, open one conversation that contains Chinese text and a code block, leave a few words in the composer, and run the unpacked extension steps above. Record the DOM count, whether page state listed the messages, and whether the draft was still there. Do not press Send.

Grok: sign in at the Grok site you already use, select a reply that contains Chinese text and a code block, and copy it yourself into the ContextBridge Clipboard view with source `grok`. ContextBridge does not read Grok’s page or account. Record only whether the pasted text matched what you selected.

Composer insertion is still not performed by this extension. Copy the Markdown yourself if you need the text in the composer.
