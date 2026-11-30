import { encryptVaultPayload, decryptVaultPayload } from './vaultCrypto.js';
import {
  ALLOWED_ARTIFACT_EXTS,
  fileExt,
  isAllowedArtifactFile,
  buildArtifactFromFile
} from './mediaHelper.js';

const STORAGE_KEYS = {
  token: 'devconsole_gh_token',
  repos: 'devconsole_repos',
  activeRepo: 'devconsole_active_repo',
  syncRepo: 'devconsole_sync_repo',
  vaultPass: 'devconsole_vault_pass',
  fastProvider: 'devconsole_fast_provider',
  fastKey: 'devconsole_fast_key',
  artifactsPrefix: 'devconsole_artifacts_',
  foldersPrefix: 'devconsole_folders_',
  edgesPrefix: 'devconsole_edges_'
};

const DEFAULT_REPOS = [
  'Ricksmer/Klaro-Cabatingan-Ricksmer-G1',
  'Ricksmer/gitutor-agent',
  'Ricksmer/ai-dev-console'
];
const DEFAULT_SYNC_REPO = 'Ricksmer/gitutor-agent';
const DEFAULT_FOLDERS = ['General', 'Specs', 'Architecture', 'Media', 'Chat Uploads', 'Notes'];
// Strictly documents, spreadsheets, slides, PDFs, photos, SVGs, and videos — NO code or .md files
const ALLOWED_DOC_EXTS = ALLOWED_ARTIFACT_EXTS;
const SKIP_DIRS = new Set(['node_modules','.git','venv','.venv','__pycache__','dist','build','target','.next','.idea','.vscode']);
const RECENT_LIMIT = 10;
const NODE_W = 210;
const NODE_H = 112;

const ICONS = {
  folder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
  file: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>',
  edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>',
  link: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
};

const state = {
  token: localStorage.getItem(STORAGE_KEYS.token) || '',
  repos: loadJson(STORAGE_KEYS.repos, DEFAULT_REPOS),
  activeRepo: localStorage.getItem(STORAGE_KEYS.activeRepo) || DEFAULT_REPOS[0],
  syncRepo: localStorage.getItem(STORAGE_KEYS.syncRepo) || DEFAULT_SYNC_REPO,
  vaultPass: localStorage.getItem(STORAGE_KEYS.vaultPass) || '',
  fastProvider: localStorage.getItem(STORAGE_KEYS.fastProvider) || 'groq',
  fastKey: localStorage.getItem(STORAGE_KEYS.fastKey) || '',
  folders: [],
  artifacts: [],
  edges: [],
  selectedId: null,
  checkedIds: new Set(),
  selectMode: false,
  explorerMode: 'recent',
  connectMode: false,
  confirmAction: null,
  connectSourceId: null,
  editingId: null,
  panX: 40,
  panY: 64,
  zoom: 1,
  collapsedFolders: new Set()
};

const els = {
  artWorkspaceName: document.getElementById('artWorkspaceName'),
  tabFilesBtn: document.getElementById('tabFilesBtn'),
  tabGraphBtn: document.getElementById('tabGraphBtn'),
  syncVaultBtn: document.getElementById('syncVaultBtn'),
  syncVaultLabel: document.getElementById('syncVaultLabel'),
  aiConnectBtn: document.getElementById('aiConnectBtn'),
  aiConnectLabel: document.getElementById('aiConnectLabel'),
  artStatusBar: document.getElementById('artStatusBar'),
  artStatusText: document.getElementById('artStatusText'),
  filesPane: document.getElementById('filesPane'),
  graphPane: document.getElementById('graphPane'),
  artRepoSelect: document.getElementById('artRepoSelect'),
  addFolderBtn: document.getElementById('addFolderBtn'),
  addNodeBtn: document.getElementById('addNodeBtn'),
  uploadFileInput: document.getElementById('uploadFileInput'),
  uploadFolderInput: document.getElementById('uploadFolderInput'),
  expRecentBtn: document.getElementById('expRecentBtn'),
  expFoldersBtn: document.getElementById('expFoldersBtn'),
  artifactCountLabel: document.getElementById('artifactCountLabel'),
  selectAllBtn: document.getElementById('selectAllBtn'),
  deselectAllBtn: document.getElementById('deselectAllBtn'),
  deleteSelectedBtn: document.getElementById('deleteSelectedBtn'),
  selectedCountSpan: document.getElementById('selectedCountSpan'),
  purgeCodeBtn: document.getElementById('purgeCodeBtn'),
  codeCountSpan: document.getElementById('codeCountSpan'),
  clearAllNodesBtn: document.getElementById('clearAllNodesBtn'),
  folderTree: document.getElementById('folderTree'),
  selectModeBtn: document.getElementById('selectModeBtn'),
  selectModeLabel: document.getElementById('selectModeLabel'),
  canvasDeleteBtn: document.getElementById('canvasDeleteBtn'),
  canvasSelectedCount: document.getElementById('canvasSelectedCount'),
  connectModeBtn: document.getElementById('connectModeBtn'),
  connectModeLabel: document.getElementById('connectModeLabel'),
  autoLayoutBtn: document.getElementById('autoLayoutBtn'),
  zoomOutBtn: document.getElementById('zoomOutBtn'),
  zoomInBtn: document.getElementById('zoomInBtn'),
  zoomReadout: document.getElementById('zoomReadout'),
  resetViewBtn: document.getElementById('resetViewBtn'),
  canvasHint: document.getElementById('canvasHint'),
  graphViewport: document.getElementById('graphViewport'),
  graphStage: document.getElementById('graphStage'),
  edgesGroup: document.getElementById('edgesGroup'),
  nodesLayer: document.getElementById('nodesLayer'),
  graphEmpty: document.getElementById('graphEmpty'),
  inspectorModal: document.getElementById('inspectorModal'),
  inspectorTitle: document.getElementById('inspectorTitle'),
  inspectorMeta: document.getElementById('inspectorMeta'),
  closeInspectorBtn: document.getElementById('closeInspectorBtn'),
  nodeNameInput: document.getElementById('nodeNameInput'),
  nodeFolderSelect: document.getElementById('nodeFolderSelect'),
  nodeEnabledCheck: document.getElementById('nodeEnabledCheck'),
  nodeMediaPreview: document.getElementById('nodeMediaPreview'),
  nodeMediaImg: document.getElementById('nodeMediaImg'),
  nodeMediaBadge: document.getElementById('nodeMediaBadge'),
  nodeContentInput: document.getElementById('nodeContentInput'),
  nodeConnectionsBox: document.getElementById('nodeConnectionsBox'),
  nodeConnectionsList: document.getElementById('nodeConnectionsList'),
  deleteNodeBtn: document.getElementById('deleteNodeBtn'),
  cancelInspectorBtn: document.getElementById('cancelInspectorBtn'),
  saveInspectorBtn: document.getElementById('saveInspectorBtn'),
  confirmModal: document.getElementById('confirmModal'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmMessage: document.getElementById('confirmMessage'),
  closeConfirmBtn: document.getElementById('closeConfirmBtn'),
  confirmCancelBtn: document.getElementById('confirmCancelBtn'),
  confirmAcceptBtn: document.getElementById('confirmAcceptBtn')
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

function showStatus(text, durationMs = 3500) {
  els.artStatusText.textContent = text;
  els.artStatusBar.classList.remove('hidden');
  if (durationMs > 0) {
    clearTimeout(showStatus._t);
    showStatus._t = setTimeout(() => els.artStatusBar.classList.add('hidden'), durationMs);
  }
}

function loadWorkspaceData() {
  const repo = state.activeRepo;
  state.folders = loadJson(STORAGE_KEYS.foldersPrefix + repo, [...DEFAULT_FOLDERS]);
  if (!state.folders.includes('General')) state.folders.unshift('General');

  state.artifacts = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
  state.edges = loadJson(STORAGE_KEYS.edgesPrefix + repo, []);

  // Ensure every artifact has folder + coordinates
  let mutated = false;
  state.artifacts.forEach((a, idx) => {
    if (!a.folder) { a.folder = 'General'; mutated = true; }
    if (!state.folders.includes(a.folder)) { state.folders.push(a.folder); mutated = true; }
    if (typeof a.x !== 'number' || typeof a.y !== 'number') {
      a.x = 60 + (idx % 3) * 260;
      a.y = 80 + Math.floor(idx / 3) * 165;
      mutated = true;
    }
  });

  // Drop edges referencing deleted nodes
  const validIds = new Set(state.artifacts.map((a) => a.id));
  const cleanEdges = state.edges.filter((e) => validIds.has(e.from) && validIds.has(e.to) && e.from !== e.to);
  if (cleanEdges.length !== state.edges.length) {
    state.edges = cleanEdges;
    mutated = true;
  }

  if (mutated) saveAll();
  els.artWorkspaceName.textContent = repo;
  renderAll();
}

function saveAll() {
  const repo = state.activeRepo;
  saveJson(STORAGE_KEYS.foldersPrefix + repo, state.folders);
  saveJson(STORAGE_KEYS.artifactsPrefix + repo, state.artifacts);
  saveJson(STORAGE_KEYS.edgesPrefix + repo, state.edges);
}

function renderRepoSelect() {
  if (!state.repos.length) state.repos = [...DEFAULT_REPOS];
  if (!state.repos.includes(state.activeRepo)) state.activeRepo = state.repos[0];
  els.artRepoSelect.innerHTML = state.repos
    .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r.split('/')[1] || r)}</option>`)
    .join('');
  els.artRepoSelect.value = state.activeRepo;
}

function renderAll() {
  renderFolderTree();
  renderGraph();
  applyTransform();
}

function isAllowedDoc(name) {
  return isAllowedArtifactFile(name);
}

function openConfirm({ title, message, confirmText = 'Delete', onConfirm }) {
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmAcceptBtn.textContent = confirmText;
  state.confirmAction = onConfirm;
  els.confirmModal.classList.remove('hidden');
}

function closeConfirm() {
  els.confirmModal.classList.add('hidden');
  state.confirmAction = null;
}

function updateBulkBar() {
  const validIds = new Set(state.artifacts.map((a) => a.id));
  for (const id of [...state.checkedIds]) {
    if (!validIds.has(id)) state.checkedIds.delete(id);
  }
  const n = state.checkedIds.size;
  els.selectedCountSpan.textContent = String(n);
  els.deleteSelectedBtn.classList.toggle('hidden', n === 0);
  els.canvasSelectedCount.textContent = String(n);
  els.canvasDeleteBtn.classList.toggle('hidden', n === 0);
  const codeCount = state.artifacts.filter((a) => a.name.includes('.') && !isAllowedDoc(a.name)).length;
  els.codeCountSpan.textContent = String(codeCount);
  els.purgeCodeBtn.classList.toggle('hidden', codeCount === 0);
  els.clearAllNodesBtn.classList.toggle('hidden', state.artifacts.length === 0);
  els.artifactCountLabel.textContent = `${state.artifacts.length} file${state.artifacts.length === 1 ? '' : 's'}`;
}

function deleteArtifactById(id) {
  state.artifacts = state.artifacts.filter((a) => a.id !== id);
  state.edges = state.edges.filter((e) => e.from !== id && e.to !== id);
  state.checkedIds.delete(id);
  if (state.selectedId === id) state.selectedId = null;
  saveAll();
  renderAll();
}

// ---------- Left Panel: Recent & Folders ----------

function renderFileRow(a) {
  const ext = fileExt(a.name).toUpperCase();
  const checked = state.checkedIds.has(a.id);
  const sel = checked || state.selectedId === a.id ? 'selected-row' : '';
  const thumb = a.mediaDataUrl
    ? `<img class="recent-thumb" src="${escapeHtml(a.mediaDataUrl)}" alt="" />`
    : '';
  return `
    <div class="recent-card ${sel}" draggable="true" data-file-id="${escapeHtml(a.id)}">
      <input type="checkbox" class="artifact-toggle row-select-cb" data-select-id="${escapeHtml(a.id)}" ${checked ? 'checked' : ''} aria-label="Select ${escapeHtml(a.name)}" />
      <div class="recent-main" data-open-id="${escapeHtml(a.id)}">
        ${thumb}
        <div class="recent-text">
          <div class="recent-name">${escapeHtml(a.name)}</div>
          <div class="recent-sub">
            <span class="type-badge">${escapeHtml(ext)}</span>
            <span>${escapeHtml(a.folder || 'General')}</span>
          </div>
        </div>
      </div>
      <div class="row-actions">
        <button type="button" class="row-icon-btn row-edit-btn" data-edit-id="${escapeHtml(a.id)}" title="Edit artifact">${ICONS.edit}</button>
        <button type="button" class="row-icon-btn danger row-del-btn" data-del-id="${escapeHtml(a.id)}" title="Delete artifact">${ICONS.trash}</button>
      </div>
    </div>
  `;
}

function renderFolderTree() {
  updateBulkBar();

  if (!state.artifacts.length) {
    els.folderTree.innerHTML = `<div style="padding:14px 8px;font-size:12.5px;color:var(--muted);">No documents yet. Add a note or upload PDF, Word, or spreadsheet files.</div>`;
    return;
  }

  if (state.explorerMode === 'recent') {
    const sorted = [...state.artifacts]
      .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
      .slice(0, RECENT_LIMIT);

    const extraNote = state.artifacts.length > RECENT_LIMIT
      ? `<div style="padding:6px 4px;font-size:11.5px;color:var(--muted);text-align:center;">Showing ${RECENT_LIMIT} most recent of ${state.artifacts.length} — switch to Folders to browse all.</div>`
      : '';

    els.folderTree.innerHTML = sorted.map(renderFileRow).join('') + extraNote;
  } else {
    const grouped = new Map();
    for (const f of state.folders) grouped.set(f, []);
    for (const a of state.artifacts) {
      const f = a.folder || 'General';
      if (!grouped.has(f)) grouped.set(f, []);
      grouped.get(f).push(a);
    }

    els.folderTree.innerHTML = [...grouped.entries()].map(([folder, items]) => {
      const collapsed = state.collapsedFolders.has(folder);
      const canDelete = folder !== 'General';
      return `
        <div class="folder-group" data-folder="${escapeHtml(folder)}">
          <div class="folder-header" data-toggle-folder="${escapeHtml(folder)}">
            <div class="folder-header-left">
              ${ICONS.folder}
              <span class="folder-name">${escapeHtml(folder)}</span>
              <span class="folder-count">${items.length}</span>
            </div>
            ${canDelete ? `<button type="button" class="icon-btn small del-folder-btn" data-del-folder="${escapeHtml(folder)}" title="Delete folder">${ICONS.trash}</button>` : ''}
          </div>
          ${collapsed ? '' : `
            <div class="folder-files">
              ${items.length ? items.map(renderFileRow).join('') : `<div style="padding:6px 8px;font-size:11.5px;color:var(--muted);">Empty folder</div>`}
            </div>
          `}
        </div>
      `;
    }).join('');
  }

  // Bind folder expand/collapse & delete
  els.folderTree.querySelectorAll('[data-toggle-folder]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.del-folder-btn')) return;
      const f = el.dataset.toggleFolder;
      if (state.collapsedFolders.has(f)) state.collapsedFolders.delete(f);
      else state.collapsedFolders.add(f);
      renderFolderTree();
    });
  });

  els.folderTree.querySelectorAll('.del-folder-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const f = btn.dataset.delFolder;
      if (!confirm(`Delete folder "${f}"? Files inside will move to General.`)) return;
      state.artifacts.forEach((a) => { if (a.folder === f) a.folder = 'General'; });
      state.folders = state.folders.filter((x) => x !== f);
      saveAll();
      renderAll();
    });
  });

  // Bind row select checkboxes
  els.folderTree.querySelectorAll('.row-select-cb').forEach((cb) => {
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', () => {
      const id = cb.dataset.selectId;
      if (cb.checked) state.checkedIds.add(id);
      else state.checkedIds.delete(id);
      updateBulkBar();
      cb.closest('.recent-card')?.classList.toggle('selected-row', cb.checked);
    });
  });

  // Bind row open / edit / delete
  els.folderTree.querySelectorAll('[data-open-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.openId;
      state.selectedId = id;
      renderAll();
      openInspector(id);
    });
  });

  els.folderTree.querySelectorAll('.row-edit-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openInspector(btn.dataset.editId);
    });
  });

  els.folderTree.querySelectorAll('.row-del-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = state.artifacts.find((a) => a.id === btn.dataset.delId);
      if (!item) return;
      if (!confirm(`Delete "${item.name}"?`)) return;
      deleteArtifactById(item.id);
      showStatus(`Deleted "${item.name}"`);
    });
  });

  // Drag & drop files onto folders
  els.folderTree.querySelectorAll('[data-file-id]').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', row.dataset.fileId);
    });
  });

  els.folderTree.querySelectorAll('.folder-group').forEach((grp) => {
    grp.addEventListener('dragover', (e) => {
      e.preventDefault();
      grp.classList.add('drag-over');
    });
    grp.addEventListener('dragleave', () => grp.classList.remove('drag-over'));
    grp.addEventListener('drop', (e) => {
      e.preventDefault();
      grp.classList.remove('drag-over');
      const fileId = e.dataTransfer.getData('text/plain');
      const targetFolder = grp.dataset.folder;
      const item = state.artifacts.find((a) => a.id === fileId);
      if (item && targetFolder && item.folder !== targetFolder) {
        item.folder = targetFolder;
        saveAll();
        renderAll();
        showStatus(`Moved "${item.name}" to ${targetFolder}`);
      }
    });
  });
}

// ---------- Center: Interactive Node Graph ----------

function applyTransform() {
  els.graphStage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  els.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
}

function renderGraph() {
  els.graphEmpty.classList.toggle('hidden', state.artifacts.length > 0);
  renderEdges();

  els.nodesLayer.innerHTML = state.artifacts.map((a) => {
    const isChecked = state.checkedIds.has(a.id);
    const sel = isChecked || state.selectedId === a.id ? 'selected' : '';
    const src = state.connectSourceId === a.id ? 'connect-source' : '';
    const dis = !a.enabled ? 'disabled-node' : '';
    const connCount = state.edges.filter((e) => e.from === a.id || e.to === a.id).length;
    const snippet = (a.content || '').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Empty note';
    const mediaThumb = a.mediaDataUrl
      ? `<div class="node-thumb-wrap ${a.mediaType === 'svg' ? 'is-svg' : ''}"><img src="${escapeHtml(a.mediaDataUrl)}" alt="${escapeHtml(a.name)}" /><span class="node-media-badge">${escapeHtml((a.mediaType || 'MEDIA').toUpperCase())}</span></div>`
      : '';

    return `
      <div class="graph-node ${sel} ${src} ${dis}" data-node-id="${escapeHtml(a.id)}" style="left:${a.x}px;top:${a.y}px;">
        <div class="node-top">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
            <button type="button" class="node-check-badge" data-toggle-select="${escapeHtml(a.id)}" title="Select node">${isChecked ? ICONS.check : ''}</button>
            <span class="node-folder-pill">${escapeHtml(a.folder || 'General')}</span>
          </div>
          <span class="node-active-dot" title="${a.enabled ? 'Active in prompts' : 'Paused'}"></span>
        </div>
        <div class="node-title">${escapeHtml(a.name)}</div>
        ${mediaThumb || `<div class="node-snippet">${escapeHtml(snippet)}</div>`}
        <div class="node-foot">
          <span>${connCount} link${connCount === 1 ? '' : 's'}</span>
          <button type="button" class="node-edit-btn" data-edit-node="${escapeHtml(a.id)}">Edit</button>
        </div>
      </div>
    `;
  }).join('');

  els.nodesLayer.querySelectorAll('.graph-node').forEach((nodeEl) => {
    bindNodeInteraction(nodeEl);
  });

  els.nodesLayer.querySelectorAll('.node-check-badge').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nid = btn.dataset.toggleSelect;
      if (state.checkedIds.has(nid)) state.checkedIds.delete(nid);
      else state.checkedIds.add(nid);
      renderAll();
    });
  });

  els.nodesLayer.querySelectorAll('.node-edit-btn').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openInspector(btn.dataset.editNode);
    });
  });
}

function renderEdges() {
  const byId = new Map(state.artifacts.map((a) => [a.id, a]));
  const parts = [];

  for (const edge of state.edges) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b) continue;

    const x1 = a.x + NODE_W / 2;
    const y1 = a.y + NODE_H / 2;
    const x2 = b.x + NODE_W / 2;
    const y2 = b.y + NODE_H / 2;

    // Trim end point to stop cleanly near node border
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const padStart = Math.min(60, dist / 3);
    const padEnd = Math.min(72, dist / 2.6);
    const sx = x1 + (dx / dist) * padStart;
    const sy = y1 + (dy / dist) * padStart;
    const ex = x2 - (dx / dist) * padEnd;
    const ey = y2 - (dy / dist) * padEnd;

    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2 - Math.min(36, dist * 0.12);
    const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    const label = (edge.label || 'relates to').slice(0, 24);
    const labelW = Math.max(54, label.length * 6.5 + 16);

    parts.push(`
      <g data-edge-id="${escapeHtml(edge.id)}">
        <path class="edge-path" d="${d}" marker-end="url(#arrowHead)" data-edge-hit="${escapeHtml(edge.id)}" />
        <rect class="edge-label-bg" x="${(mx - labelW / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${labelW}" height="22" data-edge-hit="${escapeHtml(edge.id)}" />
        <text class="edge-label-text" x="${mx.toFixed(1)}" y="${my.toFixed(1)}">${escapeHtml(label)}</text>
      </g>
    `);
  }

  els.edgesGroup.innerHTML = parts.join('');
  els.edgesGroup.querySelectorAll('[data-edge-hit]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const edgeId = el.dataset.edgeHit;
      const edge = state.edges.find((x) => x.id === edgeId);
      if (!edge) return;
      const next = prompt('Edit connection label (leave blank to delete connection):', edge.label || 'relates to');
      if (next === null) return;
      if (!next.trim()) {
        state.edges = state.edges.filter((x) => x.id !== edgeId);
        showStatus('Connection removed');
      } else {
        edge.label = next.trim();
        showStatus('Connection updated');
      }
      saveAll();
      renderGraph();
    });
  });
}

function bindNodeInteraction(nodeEl) {
  const id = nodeEl.dataset.nodeId;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;

  nodeEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    e.stopPropagation();
    const item = state.artifacts.find((a) => a.id === id);
    if (!item) return;

    if (state.connectMode) {
      handleConnectTap(id);
      return;
    }

    if (state.selectMode || e.shiftKey) {
      if (state.checkedIds.has(id)) state.checkedIds.delete(id);
      else state.checkedIds.add(id);
      renderAll();
      return;
    }

    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    origX = item.x;
    origY = item.y;
    nodeEl.setPointerCapture(e.pointerId);
  });

  nodeEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = (e.clientX - startX) / state.zoom;
    const dy = (e.clientY - startY) / state.zoom;
    if (Math.hypot(dx, dy) > 4) moved = true;
    const item = state.artifacts.find((a) => a.id === id);
    if (!item) return;
    item.x = Math.max(16, Math.round(origX + dx));
    item.y = Math.max(48, Math.round(origY + dy));
    nodeEl.style.left = `${item.x}px`;
    nodeEl.style.top = `${item.y}px`;
    renderEdges();
  });

  nodeEl.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    try { nodeEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    if (moved) {
      saveAll();
    } else {
      state.selectedId = id;
      // Single-click selects this node so Delete (1) is immediately available
      state.checkedIds.clear();
      state.checkedIds.add(id);
      renderAll();
    }
  });
}

function handleConnectTap(nodeId) {
  if (!state.connectSourceId) {
    state.connectSourceId = nodeId;
    const src = state.artifacts.find((a) => a.id === nodeId);
    updateCanvasHint(`Linking from "${src?.name || 'node'}" — now tap a target node`);
    renderGraph();
    return;
  }

  if (state.connectSourceId === nodeId) {
    state.connectSourceId = null;
    updateCanvasHint('Connect mode active — tap the first node');
    renderGraph();
    return;
  }

  const fromId = state.connectSourceId;
  const exists = state.edges.some((e) => e.from === fromId && e.to === nodeId);
  if (!exists) {
    const label = prompt('Connection label (e.g. depends on, uses schema, references):', 'relates to');
    if (label !== null) {
      state.edges.push({
        id: 'e-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        from: fromId,
        to: nodeId,
        label: label.trim() || 'relates to'
      });
      saveAll();
      showStatus('Connection added');
    }
  } else {
    showStatus('Those two nodes are already connected');
  }

  state.connectSourceId = null;
  updateCanvasHint('Connect mode active — tap two nodes to link them');
  renderGraph();
}

function updateCanvasHint(text) {
  if (text) {
    els.canvasHint.textContent = text;
    els.canvasHint.classList.remove('hidden');
  } else {
    els.canvasHint.classList.add('hidden');
  }
}

// Viewport pan (drag empty canvas)
let panning = false;
let panStartX = 0;
let panStartY = 0;
let panOrigX = 0;
let panOrigY = 0;

els.graphViewport.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.graph-node') || e.target.closest('.canvas-toolbar')) return;
  panning = true;
  panStartX = e.clientX;
  panStartY = e.clientY;
  panOrigX = state.panX;
  panOrigY = state.panY;
  els.graphViewport.setPointerCapture(e.pointerId);
});

els.graphViewport.addEventListener('pointermove', (e) => {
  if (!panning) return;
  state.panX = panOrigX + (e.clientX - panStartX);
  state.panY = panOrigY + (e.clientY - panStartY);
  applyTransform();
});

els.graphViewport.addEventListener('pointerup', (e) => {
  if (!panning) return;
  panning = false;
  try { els.graphViewport.releasePointerCapture(e.pointerId); } catch { /* noop */ }
});

els.graphViewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.08 : -0.08;
  state.zoom = Math.min(1.6, Math.max(0.45, Number((state.zoom + delta).toFixed(2))));
  applyTransform();
}, { passive: false });

// Arrange nodes cleanly by folder columns
function autoArrangeLayout() {
  const byFolder = new Map();
  for (const f of state.folders) byFolder.set(f, []);
  for (const a of state.artifacts) {
    const f = a.folder || 'General';
    if (!byFolder.has(f)) byFolder.set(f, []);
    byFolder.get(f).push(a);
  }

  let col = 0;
  for (const [, list] of byFolder.entries()) {
    if (!list.length) continue;
    list.forEach((a, row) => {
      a.x = 48 + col * 270;
      a.y = 76 + row * 155;
    });
    col++;
  }

  state.panX = 24;
  state.panY = 48;
  state.zoom = 0.95;
  saveAll();
  renderAll();
  showStatus('Arranged nodes by folder');
}

// ---------- AI + Offline Smart Auto-Connect ----------

async function runAutoConnect() {
  if (state.artifacts.length < 2) {
    showStatus('Add at least 2 artifacts before running Auto-Link.');
    return;
  }

  els.aiConnectBtn.disabled = true;
  els.aiConnectLabel.textContent = 'Linking...';

  try {
    if (navigator.onLine && state.fastKey) {
      const added = await aiAutoLinkWithModel();
      showStatus(added > 0 ? `AI added ${added} connection(s) and organized folders.` : 'AI checked all artifacts — connections are up to date.');
    } else {
      const added = localSmartAutoLink();
      showStatus(added > 0 ? `Smart offline scan added ${added} connection(s).` : 'No new keyword matches found. Add a Fast Chat API key in Settings for AI auto-linking.');
    }
    saveAll();
    renderAll();
  } catch (err) {
    const fallbackAdded = localSmartAutoLink();
    saveAll();
    renderAll();
    showStatus(`AI link failed (${err.message}); local scan added ${fallbackAdded} link(s).`);
  } finally {
    els.aiConnectBtn.disabled = false;
    els.aiConnectLabel.textContent = 'Auto-Link';
  }
}

function resolveFastEndpoint() {
  const key = String(state.fastKey || '').trim().replace(/^["']|["']$/g, '');
  if (!key) return { provider: state.fastProvider, key: '', err: 'No API key configured' };
  if (/^(ghp_|github_pat_|gho_|ghu_)/i.test(key)) {
    return { provider: state.fastProvider, key, err: 'Fast Key looks like a GitHub token — use a Groq (gsk_...) or Gemini (AIza...) key in Settings' };
  }
  if (key.startsWith('AIza')) return { provider: 'gemini', key, err: null };
  if (key.startsWith('gsk_')) return { provider: 'groq', key, err: null };
  return { provider: state.fastProvider, key, err: null };
}

async function aiAutoLinkWithModel() {
  const ep = resolveFastEndpoint();
  if (ep.err) throw new Error(ep.err);

  const catalog = state.artifacts.map((a) => ({
    id: a.id,
    name: a.name,
    folder: a.folder || 'General',
    excerpt: (a.content || '').slice(0, 900)
  }));

  const prompt = `You organize developer context artifacts into folders and a knowledge graph.
Given these artifacts:
${JSON.stringify(catalog, null, 2)}

Available folders: ${JSON.stringify(state.folders)}

Return ONLY valid JSON (no markdown fences) with this exact shape:
{
  "folders": { "<artifact_id>": "<best_folder_name>" },
  "connections": [
    { "from": "<artifact_id>", "to": "<artifact_id>", "label": "<short 2-3 word verb like 'uses schema' or 'implements'>" }
  ]
}
Only include genuinely meaningful connections (max 16).`;

  let raw = '';
  if (ep.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(ep.key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] })
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Invalid Gemini key in Settings' : `Gemini ${res.status}`);
    const data = await res.json();
    raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  } else {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ep.key}` },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2
      })
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Invalid Groq key in Settings' : `Groq ${res.status}`);
    const data = await res.json();
    raw = data.choices?.[0]?.message?.content || '';
  }

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Invalid JSON from model');
  const parsed = JSON.parse(jsonMatch[0]);

  const validIds = new Set(state.artifacts.map((a) => a.id));

  if (parsed.folders && typeof parsed.folders === 'object') {
    for (const [aid, folderName] of Object.entries(parsed.folders)) {
      if (!validIds.has(aid) || typeof folderName !== 'string' || !folderName.trim()) continue;
      const cleanFolder = folderName.trim().slice(0, 32);
      if (!state.folders.includes(cleanFolder)) state.folders.push(cleanFolder);
      const item = state.artifacts.find((a) => a.id === aid);
      if (item) item.folder = cleanFolder;
    }
  }

  let added = 0;
  if (Array.isArray(parsed.connections)) {
    for (const c of parsed.connections) {
      if (!validIds.has(c.from) || !validIds.has(c.to) || c.from === c.to) continue;
      const exists = state.edges.some(
        (e) => (e.from === c.from && e.to === c.to) || (e.from === c.to && e.to === c.from)
      );
      if (!exists) {
        state.edges.push({
          id: 'e-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          from: c.from,
          to: c.to,
          label: String(c.label || 'relates to').slice(0, 24)
        });
        added++;
      }
    }
  }
  return added;
}

function localSmartAutoLink() {
  const STOP = new Set([
    'the','and','for','with','from','that','this','into','your','about','file','folder','type','size',
    'modified','notes','document','pdf','doc','docx','xls','xlsx','csv','tsv','ppt','pptx','txt','rtf',
    'general','specs','architecture','copy','final','draft','new','old','v1','v2','v3','rev','edit',
    'add','summary','key','points','here','unknown','kb','mb','bytes'
  ]);

  const splitWords = (text, minLen = 3) => new Set(
    String(text || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= minLen && !STOP.has(w) && !/^\d+$/.test(w))
  );

  const stripBoilerplate = (content) => String(content || '')
    .split('\n')
    .filter((line) => !/^(File|Folder|Type|Size|Modified|Path|Notes):/i.test(line.trim()))
    .join('\n');

  const hasEdge = (aId, bId) => state.edges.some(
    (e) => (e.from === aId && e.to === bId) || (e.from === bId && e.to === aId)
  );

  const candidates = [];

  for (let i = 0; i < state.artifacts.length; i++) {
    for (let j = i + 1; j < state.artifacts.length; j++) {
      const a = state.artifacts[i];
      const b = state.artifacts[j];
      if (hasEdge(a.id, b.id)) continue;

      const baseA = a.name.replace(/\.[^.]+$/, '').toLowerCase();
      const baseB = b.name.replace(/\.[^.]+$/, '').toLowerCase();
      const bodyA = stripBoilerplate(a.content).toLowerCase();
      const bodyB = stripBoilerplate(b.content).toLowerCase();

      const nameTokA = splitWords(baseA, 3);
      const nameTokB = splitWords(baseB, 3);
      const bodyTokA = splitWords(bodyA, 4);
      const bodyTokB = splitWords(bodyB, 4);

      const sharedName = [...nameTokA].filter((w) => nameTokB.has(w));
      const sharedBody = [...bodyTokA].filter((w) => bodyTokB.has(w));
      const sameSubfolder = (a.folder || 'General') === (b.folder || 'General') && (a.folder || 'General') !== 'General';

      if (baseB.length >= 4 && bodyA.includes(baseB)) {
        candidates.push({ from: a.id, to: b.id, label: 'references', score: 100 });
      } else if (baseA.length >= 4 && bodyB.includes(baseA)) {
        candidates.push({ from: b.id, to: a.id, label: 'references', score: 100 });
      } else if (sharedName.length >= 1) {
        const topic = sharedName.sort((x, y) => y.length - x.length)[0];
        candidates.push({ from: a.id, to: b.id, label: topic.slice(0, 20), score: 50 + sharedName.length * 15 });
      } else if (sharedBody.length >= 3) {
        candidates.push({ from: a.id, to: b.id, label: sharedBody[0].slice(0, 20), score: 30 + sharedBody.length * 5 });
      } else if (sameSubfolder) {
        candidates.push({ from: a.id, to: b.id, label: (a.folder || 'related').slice(0, 20), score: 10 });
      }
    }
  }

  candidates.sort((x, y) => y.score - x.score);
  const degree = new Map();
  let added = 0;
  const MAX_LINKS = 24;

  for (const c of candidates) {
    if (added >= MAX_LINKS) break;
    if (hasEdge(c.from, c.to)) continue;
    const d1 = degree.get(c.from) || 0;
    const d2 = degree.get(c.to) || 0;
    // Keep same-folder fallback clean (chain/hub, not an all-to-all mesh)
    if (c.score <= 10 && (d1 >= 2 || d2 >= 2)) continue;
    if (d1 >= 5 || d2 >= 5) continue;

    state.edges.push({
      id: 'e-' + Date.now() + '-' + added + '-' + Math.random().toString(36).slice(2, 6),
      from: c.from,
      to: c.to,
      label: c.label
    });
    degree.set(c.from, d1 + 1);
    degree.set(c.to, d2 + 1);
    added++;
  }
  return added;
}

// ---------- Inspector Modal ----------

function openInspector(id = null) {
  state.editingId = id;
  els.nodeFolderSelect.innerHTML = state.folders
    .map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`)
    .join('');

  if (id) {
    const item = state.artifacts.find((a) => a.id === id);
    if (!item) return;
    els.inspectorTitle.textContent = 'Edit Artifact';
    els.inspectorMeta.textContent = `${item.folder || 'General'} · ${(new Blob([item.content || '']).size / 1024).toFixed(1)} KB`;
    els.nodeNameInput.value = item.name;
    els.nodeFolderSelect.value = item.folder || 'General';
    els.nodeEnabledCheck.checked = !!item.enabled;
    els.nodeContentInput.value = item.content || '';
    if (item.mediaDataUrl) {
      els.nodeMediaImg.src = item.mediaDataUrl;
      els.nodeMediaBadge.textContent = (item.mediaType || 'MEDIA').toUpperCase();
      els.nodeMediaPreview.classList.remove('hidden');
    } else {
      els.nodeMediaPreview.classList.add('hidden');
      els.nodeMediaImg.removeAttribute('src');
    }
    els.deleteNodeBtn.classList.remove('hidden');
    renderNodeConnections(id);
  } else {
    els.inspectorTitle.textContent = 'New Artifact';
    els.inspectorMeta.textContent = state.activeRepo;
    els.nodeNameInput.value = '';
    els.nodeFolderSelect.value = state.folders[0] || 'General';
    els.nodeEnabledCheck.checked = true;
    els.nodeContentInput.value = '';
    els.nodeMediaPreview.classList.add('hidden');
    els.nodeMediaImg.removeAttribute('src');
    els.deleteNodeBtn.classList.add('hidden');
    els.nodeConnectionsBox.classList.add('hidden');
  }

  els.inspectorModal.classList.remove('hidden');
  els.nodeNameInput.focus();
}

function renderNodeConnections(id) {
  const related = state.edges.filter((e) => e.from === id || e.to === id);
  if (!related.length) {
    els.nodeConnectionsBox.classList.add('hidden');
    return;
  }

  const byId = new Map(state.artifacts.map((a) => [a.id, a]));
  els.nodeConnectionsBox.classList.remove('hidden');
  els.nodeConnectionsList.innerHTML = related.map((e) => {
    const otherId = e.from === id ? e.to : e.from;
    const other = byId.get(otherId);
    const dir = e.from === id ? `${e.label} ${ICONS.link} ${escapeHtml(other?.name || '?')}` : `${escapeHtml(other?.name || '?')} ${ICONS.link} ${e.label}`;
    return `
      <div class="conn-row">
        <span>${dir}</span>
        <button type="button" class="icon-btn small del-conn-btn" data-del-edge="${escapeHtml(e.id)}" title="Remove connection">${ICONS.trash}</button>
      </div>
    `;
  }).join('');

  els.nodeConnectionsList.querySelectorAll('.del-conn-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.edges = state.edges.filter((x) => x.id !== btn.dataset.delEdge);
      saveAll();
      renderGraph();
      renderNodeConnections(id);
    });
  });
}

function closeInspector() {
  els.inspectorModal.classList.add('hidden');
  state.editingId = null;
}

// ---------- Event Bindings ----------

els.artRepoSelect.addEventListener('change', () => {
  state.activeRepo = els.artRepoSelect.value;
  localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  state.selectedId = null;
  state.connectSourceId = null;
  loadWorkspaceData();
});

els.tabFilesBtn.addEventListener('click', () => {
  els.tabFilesBtn.classList.add('active');
  els.tabGraphBtn.classList.remove('active');
  els.filesPane.classList.add('active-mobile');
  els.graphPane.classList.remove('active-mobile');
});

els.tabGraphBtn.addEventListener('click', () => {
  els.tabGraphBtn.classList.add('active');
  els.tabFilesBtn.classList.remove('active');
  els.graphPane.classList.add('active-mobile');
  els.filesPane.classList.remove('active-mobile');
});

els.addFolderBtn.addEventListener('click', () => {
  const name = prompt('New folder name (e.g. Backend, Specs, UI):');
  if (!name || !name.trim()) return;
  const clean = name.trim().slice(0, 32);
  if (!state.folders.includes(clean)) {
    state.folders.push(clean);
    saveAll();
    renderFolderTree();
    showStatus(`Created folder "${clean}"`);
  }
});

els.addNodeBtn.addEventListener('click', () => openInspector(null));

els.uploadFileInput.addEventListener('change', async () => {
  const files = [...(els.uploadFileInput.files || [])];
  if (!files.length) return;
  let added = 0;
  let skipped = 0;
  const now = Date.now();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!isAllowedDoc(file.name)) { skipped++; continue; }
    try {
      const built = await buildArtifactFromFile(file, 'General', file.name);
      const targetFolder = (built.mediaType === 'image' || built.mediaType === 'svg' || built.mediaType === 'video') ? 'Media' : 'General';
      if (!state.folders.includes(targetFolder)) state.folders.push(targetFolder);
      const idx = state.artifacts.length;
      state.artifacts.unshift({
        id: 'art-' + (now + i) + '-' + Math.random().toString(36).slice(2, 6),
        name: file.name,
        folder: targetFolder,
        content: built.content,
        mediaType: built.mediaType,
        mediaMime: built.mediaMime,
        mediaDataUrl: built.mediaDataUrl,
        enabled: true,
        addedAt: now + i,
        x: 60 + (idx % 3) * 260,
        y: 80 + Math.floor(idx / 3) * 180
      });
      added++;
    } catch { skipped++; }
  }
  els.uploadFileInput.value = '';
  saveAll();
  renderAll();
  showStatus(added ? `Added ${added} file(s)${skipped ? ` (ignored ${skipped} code/md/unsupported file(s))` : ''}` : 'Only PDF, Word, sheets, slides, text, photos, SVGs, and videos are allowed.');
});

// Link a directory: ONLY creates artifacts for documents, sheets, slides, PDFs, photos, SVGs, and videos.
// Strictly ignores all code files and Markdown (.md) files.
els.uploadFolderInput.addEventListener('change', async () => {
  const files = [...(els.uploadFolderInput.files || [])];
  if (!files.length) return;
  let imported = 0;
  let skipped = 0;
  const now = Date.now();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
    const parts = rel.split('/');
    if (parts.some((p) => SKIP_DIRS.has(p))) { skipped++; continue; }
    if (!isAllowedDoc(file.name)) { skipped++; continue; }

    // Keep folder depth clean (top folder or immediate parent) so sidebar stays tidy
    const folderPath = parts.length > 2 ? parts[parts.length - 2].slice(0, 32) : (parts.length === 2 ? parts[0].slice(0, 32) : 'General');
    if (!state.folders.includes(folderPath)) state.folders.push(folderPath);

    try {
      const built = await buildArtifactFromFile(file, folderPath, rel);
      const existing = state.artifacts.find((a) => a.name === file.name && (a.folder || 'General') === folderPath);
      if (existing) {
        existing.addedAt = now + i;
        if (built.mediaDataUrl && !existing.mediaDataUrl) {
          existing.mediaDataUrl = built.mediaDataUrl;
          existing.mediaType = built.mediaType;
          existing.mediaMime = built.mediaMime;
        }
      } else {
        const idx = state.artifacts.length;
        state.artifacts.unshift({
          id: 'art-' + (now + i) + '-' + Math.random().toString(36).slice(2, 6),
          name: file.name,
          folder: folderPath,
          content: built.content,
          mediaType: built.mediaType,
          mediaMime: built.mediaMime,
          mediaDataUrl: built.mediaDataUrl,
          enabled: true,
          addedAt: now + i,
          x: 60 + (idx % 3) * 260,
          y: 80 + Math.floor(idx / 3) * 180
        });
      }
      imported++;
    } catch { skipped++; }
  }

  els.uploadFolderInput.value = '';
  if (imported > 0) {
    autoArrangeLayout();
    showStatus(`Linked ${imported} document/media artifact(s) (ignored ${skipped} code/md/other files).`);
  } else {
    showStatus('No PDF, Word, sheet, slide, photo, SVG, or video files found (code & .md files are ignored).');
  }
});

// Explorer tab & bulk select/delete bindings
els.expRecentBtn.addEventListener('click', () => {
  state.explorerMode = 'recent';
  els.expRecentBtn.classList.add('active');
  els.expFoldersBtn.classList.remove('active');
  renderFolderTree();
});

els.expFoldersBtn.addEventListener('click', () => {
  state.explorerMode = 'folders';
  els.expFoldersBtn.classList.add('active');
  els.expRecentBtn.classList.remove('active');
  renderFolderTree();
});

els.selectAllBtn.addEventListener('click', () => {
  const list = state.explorerMode === 'recent'
    ? [...state.artifacts].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).slice(0, RECENT_LIMIT)
    : state.artifacts;
  list.forEach((a) => state.checkedIds.add(a.id));
  renderFolderTree();
});

els.deselectAllBtn.addEventListener('click', () => {
  state.checkedIds.clear();
  renderFolderTree();
});

function deleteCheckedArtifacts() {
  const n = state.checkedIds.size;
  if (!n) return;
  openConfirm({
    title: `Delete ${n} selected node${n === 1 ? '' : 's'}?`,
    message: `This will permanently remove ${n} selected artifact${n === 1 ? '' : 's'} and any connections linked to ${n === 1 ? 'it' : 'them'}.`,
    confirmText: `Delete (${n})`,
    onConfirm: () => {
      const toDrop = new Set(state.checkedIds);
      state.artifacts = state.artifacts.filter((a) => !toDrop.has(a.id));
      state.edges = state.edges.filter((e) => !toDrop.has(e.from) && !toDrop.has(e.to));
      if (toDrop.has(state.selectedId)) state.selectedId = null;
      state.checkedIds.clear();
      const usedFolders = new Set(state.artifacts.map((a) => a.folder || 'General'));
      state.folders = state.folders.filter((f) => DEFAULT_FOLDERS.includes(f) || usedFolders.has(f));
      saveAll();
      renderAll();
      showStatus(`Deleted ${n} artifact(s)`);
    }
  });
}

els.deleteSelectedBtn.addEventListener('click', deleteCheckedArtifacts);
els.canvasDeleteBtn.addEventListener('click', deleteCheckedArtifacts);

els.purgeCodeBtn.addEventListener('click', () => {
  const codeIds = new Set(state.artifacts.filter((a) => a.name.includes('.') && !isAllowedDoc(a.name)).map((a) => a.id));
  if (!codeIds.size) return;
  openConfirm({
    title: `Remove ${codeIds.size} code file${codeIds.size === 1 ? '' : 's'}?`,
    message: 'Only code/non-document files will be removed. Your PDFs, Word docs, spreadsheets, slides, and notes will stay untouched.',
    confirmText: `Remove (${codeIds.size})`,
    onConfirm: () => {
      state.artifacts = state.artifacts.filter((a) => !codeIds.has(a.id));
      state.edges = state.edges.filter((e) => !codeIds.has(e.from) && !codeIds.has(e.to));
      for (const id of codeIds) state.checkedIds.delete(id);
      if (codeIds.has(state.selectedId)) state.selectedId = null;
      const usedFolders = new Set(state.artifacts.map((a) => a.folder || 'General'));
      state.folders = state.folders.filter((f) => DEFAULT_FOLDERS.includes(f) || usedFolders.has(f));
      saveAll();
      renderAll();
      showStatus(`Removed ${codeIds.size} code file(s)`);
    }
  });
});

els.clearAllNodesBtn.addEventListener('click', () => {
  if (!state.artifacts.length) return;
  const total = state.artifacts.length;
  const linkTotal = state.edges.length;
  openConfirm({
    title: 'Clear all nodes?',
    message: `Are you sure you want to delete all ${total} artifact node${total === 1 ? '' : 's'}${linkTotal ? ` and ${linkTotal} connection${linkTotal === 1 ? '' : 's'}` : ''} in this workspace? You can re-import your directory cleanly afterwards.`,
    confirmText: 'Yes, clear all',
    onConfirm: () => {
      state.artifacts = [];
      state.edges = [];
      state.folders = [...DEFAULT_FOLDERS];
      state.checkedIds.clear();
      state.selectedId = null;
      state.connectSourceId = null;
      saveAll();
      renderAll();
      showStatus('Cleared all nodes — ready to re-import.');
    }
  });
});

els.selectModeBtn.addEventListener('click', () => {
  state.selectMode = !state.selectMode;
  if (state.selectMode && state.connectMode) {
    state.connectMode = false;
    state.connectSourceId = null;
    els.connectModeBtn.classList.remove('active');
    els.connectModeLabel.textContent = 'Connect';
  }
  els.selectModeBtn.classList.toggle('active', state.selectMode);
  els.selectModeLabel.textContent = state.selectMode ? 'Selecting...' : 'Select';
  updateCanvasHint(state.selectMode ? 'Multi-select active — tap nodes to select or deselect, then tap Delete' : '');
  renderGraph();
});

els.closeConfirmBtn.addEventListener('click', closeConfirm);
els.confirmCancelBtn.addEventListener('click', closeConfirm);
els.confirmAcceptBtn.addEventListener('click', () => {
  const fn = state.confirmAction;
  closeConfirm();
  if (fn) fn();
});

// ---------- Desktop <-> Phone Cloud Sync via private GitHub repo ----------

function vaultPathForRepo(repo) {
  return `.gaeo-vault/${repo.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`;
}

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function syncVaultWithGitHub(mode = 'push') {
  if (!navigator.onLine) {
    showStatus('Offline — changes stay saved locally until you reconnect.');
    return;
  }
  if (!state.token || !state.syncRepo) {
    showStatus('Connect GitHub and set your Sync Repo in Settings first.');
    return;
  }

  els.syncVaultBtn.disabled = true;
  els.syncVaultLabel.textContent = mode === 'pull' ? 'Loading...' : 'Syncing...';

  const filePath = vaultPathForRepo(state.activeRepo);
  const apiUrl = `https://api.github.com/repos/${state.syncRepo}/contents/${filePath}`;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${state.token}`,
    'X-GitHub-Api-Version': '2022-11-28'
  };

  try {
    // Hard security gate: verify Sync Repo is strictly PRIVATE before uploading any files
    const repoCheck = await fetch(`https://api.github.com/repos/${state.syncRepo}`, { headers });
    if (!repoCheck.ok) {
      throw new Error(`Sync repo "${state.syncRepo}" not found or inaccessible (${repoCheck.status})`);
    }
    const repoMeta = await repoCheck.json();
    if (repoMeta.private !== true) {
      throw new Error(`Blocked for your security: "${state.syncRepo}" is PUBLIC. Set a PRIVATE Sync Repo in Settings.`);
    }

    const getRes = await fetch(apiUrl, { headers });
    let remoteSha = null;
    let remoteData = null;

    if (getRes.ok) {
      const json = await getRes.json();
      remoteSha = json.sha;
      if (json.content) {
        const envelope = JSON.parse(decodeBase64Utf8(json.content));
        remoteData = await decryptVaultPayload(envelope, state.vaultPass);
      }
    } else if (getRes.status !== 404) {
      throw new Error(`GitHub ${getRes.status}`);
    }

    if (mode === 'pull') {
      if (remoteData && Array.isArray(remoteData.artifacts)) {
        const localTs = Number(localStorage.getItem('devconsole_vault_ts_' + state.activeRepo) || 0);
        const remoteTs = Number(remoteData.updatedAt || 0);
        if (remoteTs > localTs || !state.artifacts.length) {
          state.folders = Array.isArray(remoteData.folders) && remoteData.folders.length ? remoteData.folders : [...DEFAULT_FOLDERS];
          state.artifacts = remoteData.artifacts;
          state.edges = Array.isArray(remoteData.edges) ? remoteData.edges : [];
          localStorage.setItem('devconsole_vault_ts_' + state.activeRepo, String(remoteTs || Date.now()));
          saveAll();
          renderAll();
          showStatus(`Loaded ${state.artifacts.length} private artifact(s) from ${state.syncRepo}`);
        }
      }
      return;
    }

    // Push local vault (end-to-end AES-256-GCM encrypted when Vault Passphrase is set)
    const now = Date.now();
    const rawPayload = {
      workspace: state.activeRepo,
      updatedAt: now,
      folders: state.folders,
      artifacts: state.artifacts,
      edges: state.edges
    };

    const toUpload = state.vaultPass
      ? await encryptVaultPayload(rawPayload, state.vaultPass)
      : rawPayload;

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `chore(vault): sync encrypted artifacts for ${state.activeRepo}`,
        content: encodeBase64Utf8(JSON.stringify(toUpload, null, 2)),
        ...(remoteSha ? { sha: remoteSha } : {})
      })
    });
    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub ${putRes.status}`);
    }
    localStorage.setItem('devconsole_vault_ts_' + state.activeRepo, String(now));
    showStatus(
      state.vaultPass
        ? `Encrypted (AES-256-GCM) and synced ${state.artifacts.length} artifact(s) to private repo.`
        : `Synced ${state.artifacts.length} artifact(s) to private repo. Tip: add a Vault Passphrase in Settings for end-to-end encryption.`
    );
  } catch (err) {
    if (mode !== 'pull' || /passphrase|Blocked/i.test(err.message)) {
      showStatus(err.message, 6000);
    }
  } finally {
    els.syncVaultBtn.disabled = false;
    els.syncVaultLabel.textContent = 'Sync';
  }
}

els.syncVaultBtn.addEventListener('click', () => syncVaultWithGitHub('push'));

els.connectModeBtn.addEventListener('click', () => {
  state.connectMode = !state.connectMode;
  state.connectSourceId = null;
  if (state.connectMode && state.selectMode) {
    state.selectMode = false;
    els.selectModeBtn.classList.remove('active');
    els.selectModeLabel.textContent = 'Select';
  }
  els.connectModeBtn.classList.toggle('active', state.connectMode);
  els.connectModeLabel.textContent = state.connectMode ? 'Connecting...' : 'Connect';
  updateCanvasHint(state.connectMode ? 'Connect mode active — tap two nodes to link them' : '');
  renderGraph();
});

els.autoLayoutBtn.addEventListener('click', autoArrangeLayout);
els.aiConnectBtn.addEventListener('click', runAutoConnect);

els.zoomInBtn.addEventListener('click', () => {
  state.zoom = Math.min(1.6, Number((state.zoom + 0.15).toFixed(2)));
  applyTransform();
});
els.zoomOutBtn.addEventListener('click', () => {
  state.zoom = Math.max(0.45, Number((state.zoom - 0.15).toFixed(2)));
  applyTransform();
});
els.resetViewBtn.addEventListener('click', () => {
  state.panX = 32;
  state.panY = 56;
  state.zoom = 1;
  applyTransform();
});

els.closeInspectorBtn.addEventListener('click', closeInspector);
els.cancelInspectorBtn.addEventListener('click', closeInspector);

els.saveInspectorBtn.addEventListener('click', () => {
  const name = els.nodeNameInput.value.trim();
  const folder = els.nodeFolderSelect.value || 'General';
  const enabled = els.nodeEnabledCheck.checked;
  const content = els.nodeContentInput.value;
  if (!name) {
    alert('Please enter a file name.');
    return;
  }

  if (state.editingId) {
    const item = state.artifacts.find((a) => a.id === state.editingId);
    if (item) {
      item.name = name;
      item.folder = folder;
      item.enabled = enabled;
      item.content = content;
    }
  } else {
    const idx = state.artifacts.length;
    state.artifacts.unshift({
      id: 'art-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name,
      folder,
      enabled,
      content,
      addedAt: Date.now(),
      x: 60 + (idx % 3) * 260,
      y: 80 + Math.floor(idx / 3) * 160
    });
  }

  saveAll();
  closeInspector();
  renderAll();
});

els.deleteNodeBtn.addEventListener('click', () => {
  if (!state.editingId) return;
  if (!confirm('Delete this artifact and its connections?')) return;
  state.artifacts = state.artifacts.filter((a) => a.id !== state.editingId);
  state.edges = state.edges.filter((e) => e.from !== state.editingId && e.to !== state.editingId);
  if (state.selectedId === state.editingId) state.selectedId = null;
  saveAll();
  closeInspector();
  renderAll();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

renderRepoSelect();
loadWorkspaceData();
if (state.token && navigator.onLine) {
  syncVaultWithGitHub('pull');
}
