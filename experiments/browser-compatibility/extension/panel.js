document.querySelector('#run').addEventListener('click', async () => {
  const out = document.querySelector('#out');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined || !tab.url) {
    out.textContent = 'No active tab.';
    return;
  }
  let host = '';
  try {
    host = new URL(tab.url).host;
  } catch {
    out.textContent = 'The tab URL could not be read.';
    return;
  }
  if (host !== 'chatgpt.com' && host !== 'chat.openai.com') {
    out.textContent = `Refusing ${host}. Open a chatgpt.com or chat.openai.com tab.`;
    return;
  }
  const isolated = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'ISOLATED',
    func: readDom,
  });
  const main = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: readState,
  });
  const dom = isolated[0]?.result;
  const state = main[0]?.result;
  out.textContent = JSON.stringify(
    {
      url: tab.url,
      dom,
      state,
      note: 'A count is not proof the extractor is complete. Do not paste cookies or tokens here. Nothing was sent.',
    },
    null,
    2,
  );
});

function readDom() {
  const nodes = Array.from(document.querySelectorAll('[data-message-author-role]'));
  const roles = nodes.map((node) => node.getAttribute('data-message-author-role') || 'unknown');
  const texts = nodes.map((node) => (node.textContent || '').replace(/\s+/g, ' ').trim());
  return {
    world: 'ISOLATED',
    count: texts.filter((text) => text.length > 0).length,
    roles,
    hasChinese: texts.some((text) => /[\u3400-\u9fff]/.test(text)),
    hasCodeFence: texts.some((text) => text.includes('```')),
    preview: texts.slice(0, 4).map((text) => text.slice(0, 80)),
  };
}

function readState() {
  const page = window;
  const nextData = page.__NEXT_DATA__;
  const script = document.querySelector('script#__NEXT_DATA__');
  const scriptText = script ? script.textContent || '' : '';
  let stateMessages = 0;
  const walk = (value, depth) => {
    if (!value || typeof value !== 'object' || depth > 14) return;
    const record = value;
    const role = record.author && record.author.role ? record.author.role : record.role;
    const parts = record.content && record.content.parts;
    if ((role === 'user' || role === 'assistant') && Array.isArray(parts)) stateMessages += 1;
    for (const child of Object.values(record)) walk(child, depth + 1);
  };
  if (nextData) walk(nextData, 0);
  return {
    world: 'MAIN',
    href: location.href,
    hasNextDataGlobal: Boolean(nextData),
    hasNextDataScript: scriptText.length > 0,
    stateMessages,
    scriptHasChinese: /[\u3400-\u9fff]/.test(scriptText),
    scriptHasCodeFence: scriptText.includes('```'),
  };
}
