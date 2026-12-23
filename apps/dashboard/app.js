const notice = document.querySelector('#notice');
const state = { projects: [], packets: [], clients: [], selectedPacket: null, prepared: null };

document.querySelectorAll('nav button').forEach((button) => {
  button.addEventListener('click', () => show(button.dataset.view));
});

document.querySelector('#project-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const rootPath = String(data.get('rootPath') || '').trim();
  await api('/api/v1/projects', {
    method: 'POST',
    body: JSON.stringify({
      name: String(data.get('name') || ''),
      ...(rootPath ? { rootPath } : {}),
    }),
  });
  event.target.reset();
  await refreshProjects();
  say('Project created.');
});

document.querySelector('#packet-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const messages = String(data.get('messages') || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf(':');
      if (split <= 0) throw new Error('Each message line must look like role: text');
      const role = line.slice(0, split).trim();
      return { role, text: line.slice(split + 1).trim() };
    });
  await api('/api/v1/packets', {
    method: 'POST',
    body: JSON.stringify({
      projectId: data.get('projectId'),
      sourceClient: data.get('sourceClient'),
      sourceRef: data.get('sourceRef'),
      title: data.get('title'),
      messages,
    }),
  });
  event.target.reset();
  await refreshPackets();
  say('Packet stored.');
});

document.querySelector('#transfer-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  state.prepared = await api('/api/v1/transfers', {
    method: 'POST',
    body: JSON.stringify({
      packetId: data.get('packetId'),
      destinationClientId: data.get('destinationClientId'),
      destinationRoot: data.get('destinationRoot'),
    }),
  });
  await showTransferPreview();
});

document.querySelector('#history-project').addEventListener('change', () => {
  void loadHistory();
});

document.querySelector('#clipboard-preview').addEventListener('click', () => {
  void previewClipboard();
});

document
  .querySelector('#clipboard-form select[name="projectId"]')
  .addEventListener('change', () => {
    void refreshClipboard();
  });

document.querySelector('#clipboard-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const text = String(data.get('text') ?? '');
  const sourceRef = 'clipboard';
  const title = String(data.get('title') || '').trim() || 'Clipboard import';
  const processor = String(data.get('processorClient') || '');
  const acknowledged = data.get('acknowledgeFindings') === 'on';
  const scan = await api('/api/v1/privacy/preview', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  if (scan.findings.length > 0 && !acknowledged) {
    await previewClipboard();
    say('扫描有结果。勾选已审阅后，才能交给所选模型。');
    return;
  }
  const packet = await api('/api/v1/packets', {
    method: 'POST',
    body: JSON.stringify({
      projectId: data.get('projectId'),
      sourceClient: data.get('sourceClient'),
      sourceRef,
      title,
      messages: [{ role: 'user', text }],
    }),
  });
  await api('/api/v1/client-reads', {
    method: 'POST',
    body: JSON.stringify({
      packetId: packet.id,
      destinationClientId: processor,
      confirm: true,
      acknowledgeFindings: acknowledged,
    }),
  });
  event.target.querySelector('textarea').value = '';
  await refreshClipboard();
  say(`已批准 ${clientLabel(processor)} 读取这份输入。没有打开它，也没有发送。`);
});

async function boot() {
  const health = await api('/api/v1/health');
  document.querySelector('#service-line').textContent =
    `Service ${health.status} on ${health.bind}. Protocol ${health.protocol}. No model is called.`;
  state.clients = await api('/api/v1/clients');
  fillClients();
  await refreshProjects();
  await loadOverview();
  if (!document.querySelector('#clipboard').hidden) await refreshClipboard();
}

function show(view) {
  document.querySelectorAll('#legacy section').forEach((section) => {
    section.hidden = section.id !== view;
  });
  document.querySelectorAll('nav button').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  if (view === 'overview') void loadOverview();
  if (view === 'context') void refreshPackets();
  if (view === 'transfers') void refreshPackets();
  if (view === 'history') void loadHistory();
  if (view === 'clipboard') void refreshClipboard();
}

async function loadOverview() {
  const status = await api('/api/v1/status');
  const interrupted = status.operations.filter((item) =>
    ['writing', 'files_present', 'receipts_recorded', 'interrupted', 'mismatch'].includes(
      item.state,
    ),
  );
  const host = document.querySelector('#overview-body');
  host.replaceChildren();
  host.append(card('Clients', status.clients.map((client) => clientLine(client)).join('\n')));
  host.append(
    card(
      'Projects',
      status.projects
        .map((project) => `${project.name}  ${project.rootPath || 'no workspace'}`)
        .join('\n') || 'No projects yet.',
    ),
  );
  host.append(
    card(
      'Recent transfers',
      status.transfers
        .map(
          (transfer) => `${transfer.state}  ${transfer.destinationClientId}  ${transfer.packetId}`,
        )
        .join('\n') || 'No transfers yet.',
    ),
  );
  const recovery = document.createElement('p');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Reconcile interrupted exports';
  button.addEventListener('click', async () => {
    const report = await api('/api/v1/recovery', { method: 'POST', body: '{}' });
    say(report.map((item) => `${item.action}: ${item.detail}`).join(' '));
    await loadOverview();
  });
  recovery.append(button);
  host.append(
    card(
      'Interrupted or failed operations',
      interrupted.map((item) => `${item.state}  ${item.transferId}  ${item.detail}`).join('\n') ||
        'None recorded.',
    ),
  );
  host.append(recovery);
}

async function refreshProjects() {
  state.projects = await api('/api/v1/projects');
  const grants = await api('/api/v1/local-mcp');
  const list = document.querySelector('#project-list');
  list.replaceChildren();
  for (const project of state.projects) {
    const row = card(project.name, project.id + '\n' + (project.rootPath || 'No workspace path.'));
    for (const client of ['cursor', 'chatgpt']) {
      const grant = grants.find((item) => item.clientId === client);
      const name = client === 'cursor' ? 'Cursor' : 'Codex';
      const button = document.createElement('button');
      button.type = 'button';
      const connected = grant?.projectIds.includes(project.id);
      button.disabled = !grant;
      button.textContent =
        name +
        (grant
          ? connected
            ? ' connected · Revoke'
            : ' · Connect MCP'
          : ' · Credential unavailable');
      button.onclick = async () => {
        if (
          !window.confirm(
            (connected ? 'Revoke ' : 'Grant ') +
              name +
              ' MCP access to ' +
              project.name +
              '? Auto-share may allow immediate access to approved memory.',
          )
        )
          return;
        const action = connected ? 'revoke-project' : 'grant-project';
        await api('/api/v1/mcp-clients/' + encodeURIComponent(grant.id) + '/' + action, {
          method: 'POST',
          body: JSON.stringify({ projectId: project.id, localClient: client, confirm: true }),
        });
        await refreshProjects();
      };
      row.append(button);
    }
    list.append(row);
  }
  for (const select of document.querySelectorAll('select[name="projectId"], #history-project')) {
    select.replaceChildren();
    for (const project of state.projects) {
      const option = document.createElement('option');
      option.value = project.id;
      option.textContent = project.name;
      select.append(option);
    }
  }
}

async function refreshPackets() {
  const select = document.querySelector('#packet-form select[name="projectId"]');
  const projectId = select.value;
  const list = document.querySelector('#packet-list');
  list.replaceChildren();
  const packetSelect = document.querySelector('#transfer-form select[name="packetId"]');
  packetSelect.replaceChildren();
  if (!projectId) return;
  const history = await api(`/api/v1/projects/${encodeURIComponent(projectId)}/history`);
  state.packets = history.packets;
  for (const packet of history.packets) {
    const option = document.createElement('option');
    option.value = packet.id;
    option.textContent = `${packet.body.source_client} ${packet.id.slice(0, 8)}`;
    packetSelect.append(option);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Inspect';
    button.addEventListener('click', () => {
      void inspectPacket(packet.id);
    });
    const block = card(
      packet.id,
      `parent ${packet.parentPacketId || 'none'}\nsource ${packet.body.source_client} ${packet.body.source_ref}\nsha256 ${packet.sha256}`,
    );
    block.append(button);
    list.append(block);
  }
}

async function inspectPacket(id) {
  const packet = await api(`/api/v1/packets/${encodeURIComponent(id)}`);
  const scan = await api(`/api/v1/packets/${encodeURIComponent(id)}/scan`, {
    method: 'POST',
    body: '{}',
  });
  const markdown = await fetch(`/api/v1/packets/${encodeURIComponent(id)}/markdown`, {
    credentials: 'same-origin',
  }).then((response) => response.text());
  const detail = document.querySelector('#packet-detail');
  detail.hidden = false;
  detail.replaceChildren();
  detail.append(element('h3', packet.id));
  detail.append(
    element(
      'p',
      `Source ${packet.body.source_client}. Reference ${packet.body.source_ref}. Parent ${packet.parentPacketId || 'none'}.`,
    ),
  );
  for (const message of packet.body.messages) {
    detail.append(element('h3', `${message.ordinal}. ${message.role}`));
    detail.append(element('pre', message.text));
  }
  detail.append(element('h3', 'Privacy findings'));
  detail.append(
    element(
      'p',
      scan.findings.length === 0
        ? scan.limitation
        : scan.findings
            .map((finding) => `${finding.category} at ${finding.start}: ${finding.match}`)
            .join('\n') + `\n${scan.limitation}`,
    ),
  );
  detail.append(element('h3', 'Markdown preview'));
  detail.append(element('pre', markdown));
  state.selectedPacket = packet;
}

async function showTransferPreview() {
  const transfer = state.prepared;
  const packet = await api(`/api/v1/packets/${encodeURIComponent(transfer.packetId)}`);
  const scan = await api(`/api/v1/packets/${encodeURIComponent(transfer.packetId)}/scan`, {
    method: 'POST',
    body: '{}',
  });
  const detail = document.querySelector('#transfer-detail');
  detail.hidden = false;
  detail.replaceChildren();
  detail.append(element('h3', `Prepared ${transfer.id}`));
  detail.append(
    element(
      'p',
      `Destination ${transfer.destinationClientId}. Workspace ${transfer.destinationRoot}. This has not written a file and has not started the destination.`,
    ),
  );
  for (const message of packet.body.messages) {
    detail.append(element('pre', `${message.role}: ${message.text}`));
  }
  const findings = scan.findings;
  detail.append(
    element(
      'p',
      findings.length
        ? findings.map((finding) => `${finding.category}: ${finding.match}`).join('\n')
        : 'No scanner findings. A clean scan does not prove the absence of secrets.',
    ),
  );
  if (findings.length) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'ack-findings';
    label.append(
      box,
      document.createTextNode(' I reviewed these findings and still want to transfer this text.'),
    );
    detail.append(label);
  }
  const confirm = document.createElement('button');
  confirm.type = 'button';
  confirm.textContent = 'Confirm transfer';
  confirm.addEventListener('click', async () => {
    const acknowledgeFindings = document.querySelector('#ack-findings')?.checked === true;
    try {
      await api(`/api/v1/transfers/${encodeURIComponent(transfer.id)}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true, acknowledgeFindings }),
      });
      const exported = await api(`/api/v1/transfers/${encodeURIComponent(transfer.id)}/export`, {
        method: 'POST',
        body: '{}',
      });
      const receipts = await api(`/api/v1/transfers/${encodeURIComponent(transfer.id)}/receipts`);
      detail.append(element('h3', `File ${exported.state}`));
      detail.append(element('pre', exported.paste || exported.jsonPath));
      detail.append(element('pre', receipts.map((receipt) => receiptLine(receipt)).join('\n\n')));
      say('Export finished. A verified file does not mean a coding agent has read it.');
    } catch (error) {
      say(error.message);
    }
  });
  detail.append(confirm);
}

async function loadHistory() {
  const projectId = document.querySelector('#history-project').value;
  const host = document.querySelector('#history-body');
  host.replaceChildren();
  if (!projectId) return;
  const history = await api(`/api/v1/projects/${encodeURIComponent(projectId)}/history`);
  host.append(
    card(
      'Packets',
      history.packets
        .map((packet) => `${packet.id} parent=${packet.parentPacketId || ''} ${packet.sha256}`)
        .join('\n') || 'None',
    ),
  );
  host.append(
    card(
      'Transfers',
      history.transfers
        .map(
          (transfer) =>
            `${transfer.id} ${transfer.state} ${transfer.destinationClientId} ${transfer.kind}`,
        )
        .join('\n') || 'None',
    ),
  );
  host.append(
    card(
      'Receipts',
      history.receipts.map((receipt) => receiptLine(receipt)).join('\n\n') || 'None',
    ),
  );
  host.append(
    element(
      'p',
      'file_integrity_verified means the bytes matched the stored hash. It does not mean Claude Code, Codex, or any model read the file or finished the work.',
    ),
  );
}

function receiptLine(receipt) {
  return `${receipt.result} ${receipt.check}\n${receipt.detail}`;
}

function clientLine(client) {
  const file = client.read_packet_file ? 'file handoff' : 'no file handoff in this release';
  return `${client.id} (${client.kind}, ${file})`;
}

function clientLabel(id) {
  const names = {
    chatgpt: 'ChatGPT',
    grok: 'Grok',
    cursor: 'Cursor',
    'claude-code': 'Claude Code',
    'claude-desktop': 'Claude Desktop',
    codex: 'Codex',
  };
  return names[id] || id;
}

function clientOptions() {
  return state.clients.map((client) => {
    const option = document.createElement('option');
    option.value = client.id;
    option.textContent = clientLabel(client.id);
    return option;
  });
}

function fillClients() {
  for (const source of document.querySelectorAll(
    'select[name="sourceClient"], select[name="processorClient"]',
  )) {
    source.replaceChildren(...clientOptions());
  }
  const fileDestination = document.querySelector(
    '#transfer-form select[name="destinationClientId"]',
  );
  for (const client of state.clients) {
    if (!client.read_packet_file) continue;
    const dest = document.createElement('option');
    dest.value = client.id;
    dest.textContent = client.id;
    fileDestination.append(dest);
  }
}

async function previewClipboard() {
  const text = document.querySelector('#clipboard-form textarea').value;
  const preview = document.querySelector('#clipboard-preview-body');
  preview.hidden = false;
  preview.replaceChildren();
  preview.append(element('h3', 'Exact text'));
  preview.append(element('pre', text));
  const scan = await api('/api/v1/privacy/preview', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
  preview.append(element('h3', 'Privacy findings'));
  preview.append(
    element(
      'pre',
      scan.findings.length === 0
        ? scan.limitation
        : scan.findings
            .map((finding) => `${finding.category} at ${finding.start}: ${finding.match}`)
            .join('\n') + `\n${scan.limitation}`,
    ),
  );
}

async function refreshClipboard() {
  const projectId = document.querySelector('#clipboard-form select[name="projectId"]').value;
  const drafts = document.querySelector('#draft-list');
  drafts.replaceChildren();
  if (!projectId) return;
  const history = await api(`/api/v1/projects/${encodeURIComponent(projectId)}/history`);
  const rows = await api(`/api/v1/projects/${encodeURIComponent(projectId)}/reply-drafts`);
  if (rows.length === 0) {
    drafts.append(element('p', '还没有模型回复。第一个模型读完输入后，回复会留在这里。'));
    return;
  }
  for (const draft of rows) {
    const parent = history.packets.find((packet) => packet.id === draft.parentPacketId);
    const original = (parent?.body.messages ?? []).map((message) => message.text).join('\n\n');
    const block = document.createElement('article');
    const scan = await api('/api/v1/privacy/preview', {
      method: 'POST',
      body: JSON.stringify({ text: `${original}\n${draft.text}` }),
    });
    if (draft.status === 'rejected') {
      block.append(element('p', '这份回复已拒绝，不会转交。'));
      drafts.append(block);
      continue;
    }
    const reader = document.createElement('select');
    reader.append(...clientOptions());
    const processor = draft.sourceClientId;
    const other = [...reader.options].find((option) => option.value !== processor);
    if (other) reader.value = other.value;
    block.append(
      element(
        'h3',
        `${clientLabel(processor)} 的输出 · ${draft.status === 'draft' ? '尚未转交' : '已保存'}`,
      ),
      element('p', '原始输入，也就是前一个模型在做的事'),
      element('pre', original || '找不到原始输入。'),
      element('p', '模型输出'),
      element('pre', draft.text),
      element(
        'pre',
        scan.findings.length === 0
          ? scan.limitation
          : scan.findings
              .map((finding) => `${finding.category} at ${finding.start}: ${finding.match}`)
              .join('\n'),
      ),
    );
    const ack = document.createElement('input');
    ack.type = 'checkbox';
    const ackLabel = document.createElement('label');
    ackLabel.append(ack, document.createTextNode(' 我看过扫描结果，仍然让所选模型读取。'));
    const hand = document.createElement('button');
    hand.type = 'button';
    hand.textContent = '让所选模型理解这份输出';
    hand.addEventListener('click', () => {
      void handOutputToReader({ draft, parent, readerId: reader.value, acknowledged: ack.checked });
    });
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    actions.append(reader, hand);
    block.append(ackLabel, actions);
    drafts.append(block);
  }
}

async function handOutputToReader({ draft, parent, readerId, acknowledged }) {
  const original = (parent?.body.messages ?? []).map((message) => message.text).join('\n\n');
  const briefing = `${original}\n${draft.text}`;
  const scan = await api('/api/v1/privacy/preview', {
    method: 'POST',
    body: JSON.stringify({ text: briefing }),
  });
  if (scan.findings.length > 0 && !acknowledged) {
    say('扫描有结果。勾选已审阅后，才能让下一个模型读取。');
    return;
  }
  const replyPacket =
    draft.status === 'draft'
      ? await api(`/api/v1/reply-drafts/${encodeURIComponent(draft.id)}/approve`, {
          method: 'POST',
          body: JSON.stringify({ acknowledgeFindings: acknowledged }),
        })
      : { id: draft.packetId };
  if (!replyPacket.id) {
    say('这份回复还没有保存成 packet。');
    return;
  }
  const composed = await api('/api/v1/packets', {
    method: 'POST',
    body: JSON.stringify({
      projectId: draft.projectId,
      parentPacketId: replyPacket.id,
      sourceClient: draft.sourceClientId,
      sourceRef: `understand:${draft.id}`,
      title: `理解 ${clientLabel(draft.sourceClientId)} 的输出`,
      messages: [
        {
          role: 'user',
          text: `请根据下面的原始输入，理解前一个模型在做什么，并阅读它的输出。\n\n原始输入：\n${original}`,
        },
        { role: 'assistant', text: draft.text },
      ],
    }),
  });
  await api('/api/v1/client-reads', {
    method: 'POST',
    body: JSON.stringify({
      packetId: composed.id,
      destinationClientId: readerId,
      confirm: true,
      acknowledgeFindings: acknowledged,
    }),
  });
  say(`已批准 ${clientLabel(readerId)} 读取原始输入和这份输出。没有打开它，也没有发送。`);
  await refreshClipboard();
}

function card(title, text) {
  const block = document.createElement('article');
  block.append(element('h3', title), element('pre', text));
  return block;
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const text = await response.text();
  let body = null;
  if (text) body = JSON.parse(text);
  if (!response.ok) {
    const message = body && body.error ? body.error.message : response.statusText;
    say(message);
    throw new Error(message);
  }
  return body;
}

function say(message) {
  notice.textContent = message;
}

// Workspace uses the same HttpOnly session and API helper as Advanced.
function startWorkspace() {
  const $ = (id) => document.getElementById(id);
  const names = { cursor: 'Cursor', chatgpt: 'Codex', 'claude-desktop': 'Claude Desktop' };
  const get = (path) => api('/api/v1/' + path);
  const post = (path, data) =>
    api('/api/v1/' + path, { method: 'POST', body: JSON.stringify(data) });
  const date = (t) =>
    new Date(t).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  let id = location.hash.slice(1),
    projects = [],
    records = [],
    auto = false,
    busy = false,
    turn = 0,
    loading = false;
  function node(tag, text, cls = '') {
    const item = document.createElement(tag);
    item.textContent = text;
    item.className = cls;
    return item;
  }
  function action(text, fn, cls = '') {
    const b = node('button', text, cls);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function blocked() {
    if (busy) return true;
    if (!$('editor').hidden) {
      say('Save or cancel your note first.');
      return true;
    }
    return false;
  }
  function selectProject(next) {
    if (!$('legacy').hidden) setAdvanced(false);
    id = next;
    history.replaceState(null, '', '#' + id);
    $('filter').value = '';
    $('workspace').hidden = true;
    records = [];
    say('');
  }
  let listKey;
  function list() {
    const query = $('find').value.trim().toLowerCase();
    const key = JSON.stringify([id, query, projects.map((p) => [p.id, p.name])]);
    if (key === listKey) return;
    listKey = key;
    const items = projects
      .filter((p) => p.name.toLowerCase().includes(query))
      .map((p) => {
        const item = action(p.name, () => {
          if (!blocked()) {
            selectProject(p.id);
            refresh();
          }
        });
        item.title = p.name;
        item.setAttribute('aria-current', String(p.id === id));
        return item;
      });
    $('list').replaceChildren(
      ...(items.length ? items : [node('p', query ? 'No matches' : 'No active projects', 'hint')]),
    );
  }
  async function update(fn) {
    if (busy) return;
    busy = true;
    turn++;
    loading = false;
    say('');
    $('save').disabled = $('cancel').disabled = true;
    try {
      await fn();
    } catch (e) {
      say(e.message);
    } finally {
      busy = false;
      $('save').disabled = $('cancel').disabled = false;
      await refresh();
    }
  }
  function confirmChange(question, path, data) {
    if (!blocked() && confirm(question)) update(() => post(path, data));
  }
  let clientKey;
  function clients(project, grants, activity) {
    const key = JSON.stringify([project.id, project.name, grants, activity]);
    if (key === clientKey) return;
    clientKey = key;
    $('clients').replaceChildren(
      ...['cursor', 'chatgpt'].map((client) => {
        const name = names[client],
          grant = grants.find((g) => g.clientId === client);
        const connected = grant?.projectIds.includes(project.id);
        const line = node('div', '', 'bar client');
        const a = activity.find((x) => x.clientId === client);
        const events = [
          a?.lastReadAt && 'Last read ' + date(a.lastReadAt),
          a?.lastWriteAt && 'Last saved ' + date(a.lastWriteAt),
        ].filter(Boolean);
        line.append(
          node('b', name, 'source ' + client),
          node('span', connected ? 'Connected' : 'Disconnected', connected ? 'ok' : 'offline'),
          node('small', events.join(' · ') || 'No activity yet'),
        );
        const button = action(connected ? 'Revoke' : 'Connect', () =>
          confirmChange(
            connected
              ? 'Revoke ' + name + ' access to “' + project.name + '”?'
              : 'Connect ' +
                  name +
                  ' to “' +
                  project.name +
                  '”?' +
                  (auto ? ' This allows immediate access to approved memory.' : ''),
            'mcp-clients/' +
              encodeURIComponent(grant.id) +
              '/' +
              (connected ? 'revoke-project' : 'grant-project'),
            { projectId: project.id, localClient: client, confirm: true },
          ),
        );
        if (!grant) {
          button.disabled = true;
          line.querySelector('small').textContent = 'No active local credential';
        }
        line.append(button);
        return line;
      }),
    );
  }
  function timeline() {
    const query = $('filter').value.trim().toLowerCase();
    const items = records
      .filter((m) => m.text.toLowerCase().includes(query))
      .map((m) => {
        const draft = m.authorizationStatus === 'draft';
        const source =
          m.captureMethod === 'manual' && m.sourceModel === 'ContextBridge note'
            ? 'ContextBridge'
            : names[m.sourceClient] || m.sourceClient;
        const card = node('article', ''),
          header = node('div', ''),
          actions = node('div', '', 'actions');
        header.append(
          node(
            'b',
            source,
            'source ' +
              (source === 'Cursor' ? 'cursor' : source === names.chatgpt ? 'chatgpt' : 'other'),
          ),
          node('span', draft ? 'Draft' : auto ? 'Shared' : 'Approved', draft ? 'draft' : 'ok'),
          node('small', date(m.capturedAt)),
        );
        const path = 'memory/messages/' + encodeURIComponent(m.id) + '/';
        if (draft)
          actions.append(
            action(
              'Approve',
              () =>
                confirmChange(
                  'Approve this memory?' + (auto ? ' Connected apps can read it immediately.' : ''),
                  path + 'approve',
                  {},
                ),
              'approve',
            ),
          );
        if (m.captureMethod !== 'packet')
          actions.append(
            action('Delete', () =>
              confirmChange('Permanently delete this memory?', path + 'delete', { confirm: true }),
            ),
          );
        card.append(header, node('p', m.text), actions);
        return card;
      });
    $('timeline').replaceChildren(
      ...(items.length
        ? items
        : [
            node(
              'p',
              query
                ? 'No matching memories.'
                : 'No memories yet. Add a note or save one from a connected app.',
              'hint',
            ),
          ]),
    );
  }
  async function refresh() {
    if (busy || !$('legacy').hidden || !$('editor').hidden) return;
    const current = ++turn;
    loading = true;
    try {
      const [all, grants] = await Promise.all([get('projects'), get('local-mcp')]);
      if (current !== turn) return;
      projects = all.filter((p) => !p.archivedAt);
      const project = projects.find((p) => p.id === id) || projects.at(-1);
      if (project?.id !== id) selectProject(project?.id || '');
      list();
      $('empty').textContent = project ? '' : 'Create a project to start sharing memory.';
      if (!project) {
        $('workspace').hidden = true;
        $('sync').textContent = 'Local Core connected';
        return;
      }
      const base = 'projects/' + encodeURIComponent(id) + '/';
      const [sharing, activity, approved, drafts] = await Promise.all(
        ['shared-memory', 'mcp-activity', 'memory?status=approved', 'memory?status=draft'].map(
          (path) => get(base + path),
        ),
      );
      if (current !== turn) return;
      $('title').textContent = project.name;
      $('identity').textContent = id;
      auto = sharing.autoShare;
      $('sharing').setAttribute('aria-checked', String(auto));
      $('sharing').onclick = () =>
        confirmChange(
          auto
            ? 'Require approval for new memories? Existing authorized sessions remain active.'
            : 'Share approved memory with connected apps and automatically approve eligible new memories for “' +
                project.name +
                '”?',
          base + 'shared-memory',
          { autoShare: !auto, confirm: true },
        );
      $('explain').textContent = auto
        ? 'Connected apps can immediately read approved memories. Flagged saves still need review.'
        : 'New memories stay in drafts until approved. Authorize a session to share selected memories.';
      clients(project, grants, activity);
      $('counts').textContent =
        approved.length + (auto ? ' shared' : ' approved') + ' · ' + drafts.length + ' drafts';
      const next = [...approved, ...drafts].sort(
        (a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt),
      );
      const key = JSON.stringify([auto, next]);
      if (key !== lastTimeline || $('workspace').hidden) {
        records = next;
        timeline();
        lastTimeline = key;
      }
      $('workspace').hidden = false;
      $('sync').textContent = 'Local · Updated ' + new Date().toLocaleTimeString();
    } catch (e) {
      if (current === turn) {
        $('sync').textContent = 'Sync failed';
        $('empty').textContent = e.message;
        $('workspace').hidden = true;
      }
    } finally {
      if (current === turn) loading = false;
    }
  }
  let lastTimeline;
  $('find').oninput = list;
  $('filter').oninput = timeline;
  $('refresh').onclick = refresh;
  $('create').onclick = () => {
    if (blocked()) return;
    const name = prompt('New project name')?.trim();
    if (name)
      update(async () => {
        const p = await post('projects', { name });
        $('find').value = '';
        selectProject(p.id);
      });
  };
  $('add').onclick = () => {
    if (busy) return;
    turn++;
    loading = false;
    $('editor').hidden = false;
    $('save').textContent = auto ? 'Save and share' : 'Save draft';
    $('note').focus();
  };
  function closeEditor() {
    $('editor').hidden = true;
    $('note').value = '';
    say('');
  }
  $('cancel').onclick = () => {
    closeEditor();
    refresh();
  };
  $('editor').onsubmit = (e) => {
    e.preventDefault();
    const text = $('note').value.trim();
    if (!text) return;
    update(async () => {
      const saved = await post('projects/' + encodeURIComponent(id) + '/notes', {
        clientId: $('source').value,
        text,
        confirm: true,
      });
      closeEditor();
      $('filter').value = '';
      say(saved.status === 'draft' ? 'Saved as a draft.' : 'Memory saved.');
    });
  };
  $('advanced').onclick = async () => {
    if (blocked()) return;
    turn++;
    loading = false;
    say('');
    const open = $('legacy').hidden;
    setAdvanced(open);
    if (open) {
      try {
        await boot();
      } catch (e) {
        say(e.message);
      }
    } else refresh();
  };
  function setAdvanced(open) {
    $('legacy').hidden = !open;
    $('home').hidden = open;
    $('advanced').setAttribute('aria-expanded', String(open));
    $('advanced').textContent = open ? 'Back to workspace' : 'Advanced';
  }
  function poll() {
    if (!document.hidden && !loading && !document.activeElement.matches('input,textarea,select'))
      refresh();
  }
  document.addEventListener('visibilitychange', poll);
  window.addEventListener('focus', poll);
  setInterval(poll, 3000);
  refresh();
}
startWorkspace();
