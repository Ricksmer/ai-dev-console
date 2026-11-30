const STORAGE_KEYS = {
  token: 'devconsole_gh_token',
  repos: 'devconsole_repos',
  activeRepo: 'devconsole_active_repo',
  model: 'devconsole_model',
  cachePrefix: 'devconsole_cache_',
  outbox: 'devconsole_outbox'
};

const DEFAULT_REPOS = ['Ricksmer/Klaro-Cabatingan-Ricksmer-G1'];
const MODEL_LABELS = {
  'opencode/deepseek-v4.1-flash-free': 'DeepSeek V4.1 Flash',
  'opencode/nemotron-3.5-super-vl-free': 'Nemotron 3.5 Super',
  'opencode/mimo-v2.6-flash-free': 'MiMo V2.6 Flash',
  'opencode/flint-40b-free': 'Flint 40B'
};

const state = {
  token: localStorage.getItem(STORAGE_KEYS.token) || '',
  repos: loadJson(STORAGE_KEYS.repos, DEFAULT_REPOS),
  activeRepo: localStorage.getItem(STORAGE_KEYS.activeRepo) || DEFAULT_REPOS[0],
  model: localStorage.getItem(STORAGE_KEYS.model) || 'opencode/deepseek-v4.1-flash-free',
  threads: [],
  activeThread: null,
  messages: [],
  outbox: loadJson(STORAGE_KEYS.outbox, []),
  pollTimer: null,
  waitingForReplyAfterId: null
};

// DOM references
const els = {
  sidebar: document.getElementById('sidebar'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  menuBtn: document.getElementById('menuBtn'),
  closeSidebarBtn: document.getElementById('closeSidebarBtn'),
  repoSelect: document.getElementById('repoSelect'),
  newChatBtn: document.getElementById('newChatBtn'),
  refreshThreadsBtn: document.getElementById('refreshThreadsBtn'),
  threadList: document.getElementById('threadList'),
  networkBadge: document.getElementById('networkBadge'),
  networkBadgeText: document.getElementById('networkBadgeText'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  chatTitle: document.getElementById('chatTitle'),
  chatSubtitle: document.getElementById('chatSubtitle'),
  scheduleToggleBtn: document.getElementById('scheduleToggleBtn'),
  refreshChatBtn: document.getElementById('refreshChatBtn'),
  outboxBanner: document.getElementById('outboxBanner'),
  outboxText: document.getElementById('outboxText'),
  flushOutboxBtn: document.getElementById('flushOutboxBtn'),
  messagesPane: document.getElementById('messagesPane'),
  emptyState: document.getElementById('emptyState'),
  messagesList: document.getElementById('messagesList'),
  cloudStatusBar: document.getElementById('cloudStatusBar'),
  cloudStatusText: document.getElementById('cloudStatusText'),
  cloudRunLink: document.getElementById('cloudRunLink'),
  modelSelect: document.getElementById('modelSelect'),
  composerForm: document.getElementById('composerForm'),
  promptInput: document.getElementById('promptInput'),
  sendBtn: document.getElementById('sendBtn'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  tokenInput: document.getElementById('tokenInput'),
  reposInput: document.getElementById('reposInput'),
  settingsStatus: document.getElementById('settingsStatus'),
  clearCacheBtn: document.getElementById('clearCacheBtn'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn')
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore quota */ }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripInternalTags(text) {
  return String(text ?? '')
    .replace(/\[model:[^\]]+\]/g, '')
    .replace(/^\/(oc|opencode)\s+/i, '')
    .replace(/^###\s*OpenCode Summary\s*\(`[^`]+`\)\s*/i, '')
    .trim();
}

function extractModelFromText(text) {
  const m1 = String(text ?? '').match(/\[model:(opencode\/[^\]]+)\]/i);
  if (m1) return m1[1];
  const m2 = String(text ?? '').match(/OpenCode Summary\s*\(`([^`]+)`\)/i);
  if (m2) return m2[1];
  return null;
}

function extractPrNumbers(text, repo) {
  const escaped = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`https://github\\.com/${escaped}/pull/(\\d+)`, 'gi');
  const nums = new Set();
  let match;
  while ((match = re.exec(String(text ?? ''))) !== null) {
    nums.add(Number(match[1]));
  }
  return [...nums];
}

// Lightweight, XSS-safe offline Markdown renderer
function renderMarkdown(raw) {
  const codeBlocks = [];
  let text = String(raw ?? '').replace(/\r\n/g, '\n');

  // Extract fenced code blocks first
  text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: lang || 'code', code: code.replace(/\n$/, '') });
    return `@@CODEBLOCK_${idx}@@`;
  });

  const lines = text.split('\n');
  const html = [];
  let inList = false;

  const inlineFormat = (line) => {
    let s = escapeHtml(line);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    return s;
  };

  for (const line of lines) {
    const cbMatch = line.trim().match(/^@@CODEBLOCK_(\d+)@@$/);
    if (cbMatch) {
      if (inList) { html.push('</ul>'); inList = false; }
      const block = codeBlocks[Number(cbMatch[1])];
      html.push(
        `<div class="code-block"><div class="code-block-head"><span>${escapeHtml(block.lang)}</span><button type="button" class="copy-code-btn" data-copy="${encodeURIComponent(block.code)}">Copy</button></div><pre><code>${escapeHtml(block.code)}</code></pre></div>`
      );
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      if (inList) { html.push('</ul>'); inList = false; }
      const lvl = heading[1].length;
      html.push(`<h${lvl}>${inlineFormat(heading[2])}</h${lvl}>`);
      continue;
    }

    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    if (bullet) {
      if (!inList) { html.push('<ul>'); inList = true; }
      html.push(`<li>${inlineFormat(bullet[1])}</li>`);
      continue;
    }

    if (!line.trim()) {
      if (inList) { html.push('</ul>'); inList = false; }
      continue;
    }

    if (inList) { html.push('</ul>'); inList = false; }
    html.push(`<p>${inlineFormat(line)}</p>`);
  }
  if (inList) html.push('</ul>');
  return html.join('');
}

async function ghFetch(path, options = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(options.headers || {})
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`https://api.github.com${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `GitHub API ${res.status}`;
    try {
      const err = await res.json();
      if (err.message) msg = err.message;
    } catch { /* noop */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

function updateNetworkUi() {
  const online = navigator.onLine;
  els.networkBadge.classList.toggle('online', online);
  els.networkBadge.classList.toggle('offline', !online);
  els.networkBadgeText.textContent = online ? 'Online' : 'Offline';

  const count = state.outbox.length;
  if (!online || count > 0) {
    els.outboxBanner.classList.remove('hidden');
    if (!online) {
      els.outboxText.textContent = count > 0
        ? `Offline — ${count} queued message(s) will send when reconnected.`
        : 'Offline mode — reading cached chats. New messages will be queued.';
      els.flushOutboxBtn.classList.add('hidden');
    } else {
      els.outboxText.textContent = `Back online — ${count} queued message(s) ready to send.`;
      els.flushOutboxBtn.classList.remove('hidden');
    }
  } else {
    els.outboxBanner.classList.add('hidden');
  }
}

function renderRepoSelect() {
  if (!state.repos.length) state.repos = [...DEFAULT_REPOS];
  if (!state.repos.includes(state.activeRepo)) state.activeRepo = state.repos[0];
  els.repoSelect.innerHTML = state.repos
    .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r.split('/')[1] || r)}</option>`)
    .join('');
  els.repoSelect.value = state.activeRepo;
}

function renderThreads() {
  if (!state.threads.length) {
    els.threadList.innerHTML = `<div style="padding:12px 6px;font-size:12.5px;color:var(--muted);">No chats yet. Tap <strong>+ New Chat</strong> to start.</div>`;
    return;
  }

  els.threadList.innerHTML = state.threads
    .map((issue) => {
      const active = state.activeThread?.number === issue.number ? 'active' : '';
      const hasAuto = (issue.labels || []).some((l) => (l.name || l) === 'ai-todo');
      const time = formatShortTime(issue.updated_at);
      return `
        <button class="thread-item ${active}" data-issue="${issue.number}">
          <div class="thread-title">${escapeHtml(issue.title)}</div>
          <div class="thread-meta">
            <span>#${issue.number}</span>
            <span>·</span>
            <span>${time}</span>
            ${hasAuto ? '<span class="tag-auto">8 AM</span>' : ''}
          </div>
        </button>
      `;
    })
    .join('');

  els.threadList.querySelectorAll('.thread-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const num = Number(btn.dataset.issue);
      const found = state.threads.find((t) => t.number === num);
      if (found) {
        selectThread(found);
        closeDrawer();
      }
    });
  });
}

function formatShortTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

async function loadThreads() {
  const cacheKey = STORAGE_KEYS.cachePrefix + 'threads_' + state.activeRepo;
  const cached = loadJson(cacheKey, []);
  if (cached.length && !state.threads.length) {
    state.threads = cached;
    renderThreads();
  }

  if (!navigator.onLine) return;
  try {
    const items = await ghFetch(`/repos/${state.activeRepo}/issues?state=open&per_page=30&sort=updated`);
    // Filter out pull requests so sidebar only shows chat threads/issues
    state.threads = items.filter((it) => !it.pull_request);
    saveJson(cacheKey, state.threads);
    renderThreads();
  } catch (err) {
    console.warn('Failed to load threads:', err);
  }
}

async function selectThread(issue) {
  stopPolling();
  state.activeThread = issue;
  els.chatTitle.textContent = issue.title;
  els.chatSubtitle.textContent = `${state.activeRepo} · #${issue.number}`;
  els.emptyState.classList.add('hidden');
  updateScheduleButton();
  renderThreads();
  await loadMessages(issue);
}

function updateScheduleButton() {
  if (!state.activeThread) {
    els.scheduleToggleBtn.classList.add('hidden');
    return;
  }
  els.scheduleToggleBtn.classList.remove('hidden');
  const hasAuto = (state.activeThread.labels || []).some((l) => (l.name || l) === 'ai-todo');
  els.scheduleToggleBtn.classList.toggle('active', hasAuto);
  els.scheduleToggleBtn.textContent = hasAuto ? '⏰ 8 AM: ON' : '⏰ 8 AM Auto';
}

function startNewChat() {
  stopPolling();
  state.activeThread = null;
  state.messages = [];
  els.chatTitle.textContent = 'New Chat';
  els.chatSubtitle.textContent = `${state.activeRepo} · Free OpenCode Cloud`;
  els.scheduleToggleBtn.classList.add('hidden');
  els.messagesList.innerHTML = '';
  els.emptyState.classList.remove('hidden');
  renderThreads();
  closeDrawer();
  els.promptInput.focus();
}

async function loadMessages(issue) {
  const cacheKey = STORAGE_KEYS.cachePrefix + `msgs_${state.activeRepo}_${issue.number}`;
  const cached = loadJson(cacheKey, null);
  if (cached) {
    state.messages = cached;
    renderMessages();
  }

  if (!navigator.onLine) return;
  try {
    const comments = await ghFetch(`/repos/${state.activeRepo}/issues/${issue.number}/comments?per_page=100`);
    const msgs = [];
    if (issue.body && issue.body.trim()) {
      msgs.push({
        id: `issue-${issue.number}`,
        role: 'user',
        body: issue.body,
        created_at: issue.created_at
      });
    }
    for (const c of comments) {
      const isBot = c.user?.type === 'Bot' || c.user?.login === 'github-actions[bot]';
      msgs.push({
        id: c.id,
        role: isBot ? 'assistant' : 'user',
        body: c.body || '',
        created_at: c.created_at
      });
    }
    state.messages = msgs;
    saveJson(cacheKey, msgs);
    renderMessages();
  } catch (err) {
    console.warn('Failed to load messages:', err);
  }
}

function renderMessages() {
  const pendingForThread = state.outbox.filter(
    (q) => q.repo === state.activeRepo && q.issueNumber === (state.activeThread?.number ?? null)
  );

  const all = [...state.messages, ...pendingForThread.map((q) => ({
    id: q.id,
    role: 'user',
    body: `[model:${q.model}] ${q.text}`,
    created_at: q.created_at,
    queued: true
  }))];

  if (!all.length) {
    els.emptyState.classList.remove('hidden');
    els.messagesList.innerHTML = '';
    return;
  }

  els.emptyState.classList.add('hidden');
  els.messagesList.innerHTML = all.map((m) => {
    const modelId = extractModelFromText(m.body);
    const modelLabel = modelId ? (MODEL_LABELS[modelId] || modelId.replace('opencode/', '')) : '';
    const clean = stripInternalTags(m.body);
    const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const prNums = m.role === 'assistant' ? extractPrNumbers(m.body, state.activeRepo) : [];
    const prPlaceholders = prNums
      .map((n) => `<div class="pr-card" data-pr="${n}">Loading Pull Request #${n}…</div>`)
      .join('');

    return `
      <article class="msg ${m.role} ${m.queued ? 'queued' : ''}">
        <div class="msg-meta">
          <span>${m.role === 'assistant' ? 'OpenCode AI' : 'You'}</span>
          ${modelLabel ? `<span class="model-chip">${escapeHtml(modelLabel)}</span>` : ''}
          <span>${m.queued ? 'Queued offline' : timeStr}</span>
        </div>
        <div class="msg-bubble">
          ${renderMarkdown(clean)}
          ${prPlaceholders}
        </div>
      </article>
    `;
  }).join('');

  // Bind code copy buttons
  els.messagesList.querySelectorAll('.copy-code-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(decodeURIComponent(btn.dataset.copy));
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      } catch { /* noop */ }
    });
  });

  // Hydrate PR cards
  els.messagesList.querySelectorAll('.pr-card[data-pr]').forEach((card) => {
    hydratePrCard(card, Number(card.dataset.pr));
  });

  els.messagesPane.scrollTop = els.messagesPane.scrollHeight;
}

async function hydratePrCard(card, prNumber) {
  if (!navigator.onLine) {
    card.innerHTML = `<div class="pr-title">Pull Request #${prNumber}</div><div style="font-size:12px;color:var(--muted);">Connect to internet to view or merge.</div>`;
    return;
  }
  try {
    const pr = await ghFetch(`/repos/${state.activeRepo}/pulls/${prNumber}`);
    const status = pr.merged ? 'merged' : pr.state;
    const stats = `+${pr.additions ?? 0} / -${pr.deletions ?? 0} · ${pr.changed_files ?? 0} file(s)`;
    card.innerHTML = `
      <div class="pr-card-top">
        <span class="pr-title">PR #${pr.number}: ${escapeHtml(pr.title)}</span>
        <span class="pr-state ${status}">${status}</span>
      </div>
      <div style="font-size:12px;color:var(--muted);">${escapeHtml(stats)}</div>
      <div class="pr-actions">
        <a class="secondary-btn" href="${pr.html_url}" target="_blank" rel="noopener">View on GitHub ↗</a>
        ${status === 'open' && state.token ? `<button type="button" class="primary-btn merge-pr-btn" data-pr="${pr.number}">Merge PR</button>` : ''}
      </div>
    `;
    const mergeBtn = card.querySelector('.merge-pr-btn');
    if (mergeBtn) {
      mergeBtn.addEventListener('click', async () => {
        if (!confirm(`Merge Pull Request #${pr.number} into ${pr.base?.ref || 'main'}?`)) return;
        mergeBtn.disabled = true;
        mergeBtn.textContent = 'Merging…';
        try {
          await ghFetch(`/repos/${state.activeRepo}/pulls/${pr.number}/merge`, {
            method: 'PUT',
            body: JSON.stringify({ merge_method: 'squash' })
          });
          await hydratePrCard(card, pr.number);
        } catch (err) {
          alert(`Merge failed: ${err.message}`);
          mergeBtn.disabled = false;
          mergeBtn.textContent = 'Merge PR';
        }
      });
    }
  } catch (err) {
    card.innerHTML = `<div class="pr-title">Pull Request #${prNumber}</div><a href="https://github.com/${state.activeRepo}/pull/${prNumber}" target="_blank" rel="noopener">Open on GitHub ↗</a>`;
  }
}

async function sendPrompt(text, opts = {}) {
  const trimmed = text.trim();
  if (!trimmed) return;

  if (!state.token) {
    openSettings('Please paste your GitHub Personal Access Token first.');
    return;
  }

  const repo = opts.repo || state.activeRepo;
  const model = opts.model || state.model;
  const issueNumber = opts.issueNumber !== undefined ? opts.issueNumber : (state.activeThread?.number ?? null);

  if (!navigator.onLine) {
    state.outbox.push({
      id: 'q-' + Date.now(),
      repo,
      issueNumber,
      model,
      text: trimmed,
      created_at: new Date().toISOString()
    });
    saveJson(STORAGE_KEYS.outbox, state.outbox);
    updateNetworkUi();
    renderMessages();
    return;
  }

  const payloadBody = `/oc [model:${model}]\n${trimmed}`;
  setCloudStatus(`Sending to GitHub Cloud (${MODEL_LABELS[model] || model})…`);
  els.sendBtn.disabled = true;

  try {
    let targetIssue = state.activeThread;
    let sentCommentId = null;

    if (!issueNumber) {
      const title = trimmed.length > 64 ? trimmed.slice(0, 61) + '…' : trimmed;
      const created = await ghFetch(`/repos/${repo}/issues`, {
        method: 'POST',
        body: JSON.stringify({ title, body: payloadBody })
      });
      targetIssue = created;
      state.activeThread = created;
      state.threads = [created, ...state.threads.filter((t) => t.number !== created.number)];
      renderThreads();
      els.chatTitle.textContent = created.title;
      els.chatSubtitle.textContent = `${repo} · #${created.number}`;
      updateScheduleButton();
      state.messages = [{ id: `issue-${created.number}`, role: 'user', body: payloadBody, created_at: created.created_at }];
      renderMessages();
    } else {
      const comment = await ghFetch(`/repos/${repo}/issues/${issueNumber}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: payloadBody })
      });
      sentCommentId = comment.id;
      if (state.activeThread?.number === issueNumber) {
        state.messages.push({ id: comment.id, role: 'user', body: payloadBody, created_at: comment.created_at });
        renderMessages();
      }
    }

    if (targetIssue && state.activeThread?.number === targetIssue.number) {
      startPollingForReply(targetIssue, sentCommentId);
    }
  } catch (err) {
    hideCloudStatus();
    alert(`Could not send message: ${err.message}`);
  } finally {
    els.sendBtn.disabled = false;
  }
}

function setCloudStatus(text, runUrl = null) {
  els.cloudStatusBar.classList.remove('hidden');
  els.cloudStatusText.textContent = text;
  if (runUrl) {
    els.cloudRunLink.href = runUrl;
    els.cloudRunLink.classList.remove('hidden');
  } else {
    els.cloudRunLink.classList.add('hidden');
  }
}

function hideCloudStatus() {
  els.cloudStatusBar.classList.add('hidden');
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
  hideCloudStatus();
}

function startPollingForReply(issue, afterCommentId) {
  stopPolling();
  const startedAt = Date.now();
  const modelName = MODEL_LABELS[state.model] || state.model;
  setCloudStatus(`Waiting for GitHub Cloud (${modelName})…`);

  state.pollTimer = setInterval(async () => {
    if (!navigator.onLine || state.activeThread?.number !== issue.number) return;
    if (Date.now() - startedAt > 10 * 60 * 1000) {
      setCloudStatus('Still running — tap ↻ to check later.');
      clearInterval(state.pollTimer);
      state.pollTimer = null;
      return;
    }

    try {
      const [comments, runsData] = await Promise.all([
        ghFetch(`/repos/${state.activeRepo}/issues/${issue.number}/comments?per_page=100`),
        ghFetch(`/repos/${state.activeRepo}/actions/runs?per_page=3`).catch(() => null)
      ]);

      const latestRun = runsData?.workflow_runs?.find((r) => r.name === 'OpenCode Cloud Agent');
      if (latestRun) {
        if (latestRun.status === 'queued') {
          setCloudStatus(`Queued in GitHub Cloud (${modelName})…`, latestRun.html_url);
        } else if (latestRun.status === 'in_progress') {
          setCloudStatus(`AI working in cloud (${modelName})…`, latestRun.html_url);
        }
      }

      const botReply = comments.find((c) => {
        const isBot = c.user?.type === 'Bot' || c.user?.login === 'github-actions[bot]';
        if (!isBot) return false;
        if (afterCommentId) return c.id > afterCommentId;
        return new Date(c.created_at).getTime() >= startedAt - 10000;
      });

      if (botReply) {
        stopPolling();
        await loadMessages(issue);
      } else if (latestRun && latestRun.status === 'completed' && latestRun.conclusion !== 'success') {
        setCloudStatus(`Cloud run finished with status: ${latestRun.conclusion}`, latestRun.html_url);
        clearInterval(state.pollTimer);
        state.pollTimer = null;
      }
    } catch { /* retry next tick */ }
  }, 4000);
}

async function flushOutbox() {
  if (!navigator.onLine || !state.outbox.length) return;
  const queue = [...state.outbox];
  state.outbox = [];
  saveJson(STORAGE_KEYS.outbox, state.outbox);
  updateNetworkUi();

  for (const item of queue) {
    await sendPrompt(item.text, {
      repo: item.repo,
      model: item.model,
      issueNumber: item.issueNumber
    });
  }
}

async function toggleScheduleLabel() {
  if (!state.activeThread || !state.token) return;
  const issue = state.activeThread;
  const hasAuto = (issue.labels || []).some((l) => (l.name || l) === 'ai-todo');
  els.scheduleToggleBtn.disabled = true;

  try {
    if (hasAuto) {
      await ghFetch(`/repos/${state.activeRepo}/issues/${issue.number}/labels/ai-todo`, { method: 'DELETE' });
      issue.labels = (issue.labels || []).filter((l) => (l.name || l) !== 'ai-todo');
    } else {
      // Ensure label exists first
      await ghFetch(`/repos/${state.activeRepo}/labels`, {
        method: 'POST',
        body: JSON.stringify({ name: 'ai-todo', color: '6366f1', description: 'Queued for daily 8 AM OpenCode run' })
      }).catch(() => {});
      await ghFetch(`/repos/${state.activeRepo}/issues/${issue.number}/labels`, {
        method: 'POST',
        body: JSON.stringify({ labels: ['ai-todo'] })
      });
      issue.labels = [...(issue.labels || []), { name: 'ai-todo' }];
    }
    updateScheduleButton();
    renderThreads();
  } catch (err) {
    alert(`Could not update 8 AM Auto label: ${err.message}`);
  } finally {
    els.scheduleToggleBtn.disabled = false;
  }
}

// Drawer helpers
function openDrawer() {
  els.sidebar.classList.add('open');
  els.drawerBackdrop.classList.remove('hidden');
}
function closeDrawer() {
  els.sidebar.classList.remove('open');
  els.drawerBackdrop.classList.add('hidden');
}

// Settings modal
function openSettings(message = '') {
  els.tokenInput.value = state.token;
  els.reposInput.value = state.repos.join('\n');
  els.settingsStatus.textContent = message;
  els.settingsStatus.className = 'settings-status';
  els.settingsModal.classList.remove('hidden');
}
function closeSettings() {
  els.settingsModal.classList.add('hidden');
}

async function saveSettings() {
  const token = els.tokenInput.value.trim();
  const repos = els.reposInput.value
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => /^[^/\s]+\/[^/\s]+$/.test(s));

  if (!repos.length) {
    els.settingsStatus.textContent = 'Enter at least one repo in owner/repo format.';
    els.settingsStatus.className = 'settings-status err';
    return;
  }

  state.token = token;
  state.repos = repos;
  if (!repos.includes(state.activeRepo)) state.activeRepo = repos[0];

  localStorage.setItem(STORAGE_KEYS.token, token);
  saveJson(STORAGE_KEYS.repos, repos);
  localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  renderRepoSelect();

  if (token && navigator.onLine) {
    els.settingsStatus.textContent = 'Testing connection…';
    els.settingsStatus.className = 'settings-status';
    try {
      const me = await ghFetch('/user');
      els.settingsStatus.textContent = `Connected as @${me.login}!`;
      els.settingsStatus.className = 'settings-status ok';
      await loadThreads();
      setTimeout(closeSettings, 650);
    } catch (err) {
      els.settingsStatus.textContent = `Token error: ${err.message}`;
      els.settingsStatus.className = 'settings-status err';
    }
  } else {
    closeSettings();
    await loadThreads();
  }
}

// Event wiring
els.menuBtn.addEventListener('click', openDrawer);
els.closeSidebarBtn.addEventListener('click', closeDrawer);
els.drawerBackdrop.addEventListener('click', closeDrawer);
els.newChatBtn.addEventListener('click', startNewChat);
els.refreshThreadsBtn.addEventListener('click', loadThreads);
els.refreshChatBtn.addEventListener('click', () => {
  if (state.activeThread) loadMessages(state.activeThread);
  else loadThreads();
});
els.scheduleToggleBtn.addEventListener('click', toggleScheduleLabel);
els.flushOutboxBtn.addEventListener('click', flushOutbox);
els.openSettingsBtn.addEventListener('click', () => { closeDrawer(); openSettings(); });
els.closeSettingsBtn.addEventListener('click', closeSettings);
els.saveSettingsBtn.addEventListener('click', saveSettings);
els.clearCacheBtn.addEventListener('click', () => {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(STORAGE_KEYS.cachePrefix))
    .forEach((k) => localStorage.removeItem(k));
  els.settingsStatus.textContent = 'Local chat cache cleared.';
  els.settingsStatus.className = 'settings-status ok';
});

els.repoSelect.addEventListener('change', () => {
  state.activeRepo = els.repoSelect.value;
  localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  state.threads = [];
  startNewChat();
  loadThreads();
});

els.modelSelect.value = state.model;
els.modelSelect.addEventListener('change', () => {
  state.model = els.modelSelect.value;
  localStorage.setItem(STORAGE_KEYS.model, state.model);
});

els.promptInput.addEventListener('input', () => {
  els.promptInput.style.height = 'auto';
  els.promptInput.style.height = Math.min(els.promptInput.scrollHeight, 140) + 'px';
});

els.promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    els.composerForm.requestSubmit();
  }
});

els.composerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = els.promptInput.value;
  if (!text.trim()) return;
  els.promptInput.value = '';
  els.promptInput.style.height = 'auto';
  await sendPrompt(text);
});

document.querySelectorAll('.quick-card').forEach((card) => {
  card.addEventListener('click', () => sendPrompt(card.dataset.prompt));
});

window.addEventListener('online', () => {
  updateNetworkUi();
  if (state.outbox.length) flushOutbox();
});
window.addEventListener('offline', updateNetworkUi);

// Register PWA Service Worker for offline shell support
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Boot
renderRepoSelect();
updateNetworkUi();
loadThreads();
if (!state.token) {
  openSettings();
}
