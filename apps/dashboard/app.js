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

show('overview');
void boot();

async function boot() {
  const health = await api('/api/v1/health');
  document.querySelector('#service-line').textContent =
    `Service ${health.status} on ${health.bind}. Protocol ${health.protocol}. No model is called.`;
  state.clients = await api('/api/v1/clients');
  fillClients();
  await refreshProjects();
  await loadOverview();
}

function show(view) {
  document.querySelectorAll('main section').forEach((section) => {
    section.hidden = section.id !== view;
  });
  document.querySelectorAll('nav button').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  if (view === 'overview') void loadOverview();
  if (view === 'context') void refreshPackets();
  if (view === 'transfers') void refreshPackets();
  if (view === 'history') void loadHistory();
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
  const list = document.querySelector('#project-list');
  list.replaceChildren();
  for (const project of state.projects) {
    list.append(card(project.name, `${project.id}\n${project.rootPath || 'No workspace path.'}`));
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

function fillClients() {
  const source = document.querySelector('select[name="sourceClient"]');
  const destination = document.querySelector('select[name="destinationClientId"]');
  for (const client of state.clients) {
    const option = document.createElement('option');
    option.value = client.id;
    option.textContent = client.id;
    source.append(option);
    if (client.read_packet_file) {
      const dest = document.createElement('option');
      dest.value = client.id;
      dest.textContent = client.id;
      destination.append(dest);
    }
  }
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
