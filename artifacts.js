import {
  encryptVaultPayload,
  decryptVaultPayload,
  encryptBinaryBytes,
  decryptBinaryBytes,
  bytesToBase64,
  base64ToBytes
} from './vaultCrypto.js?v=64';
import {
  ALLOWED_ARTIFACT_EXTS,
  fileExt,
  isAllowedArtifactFile,
  buildArtifactFromFile
} from './mediaHelper.js?v=64';
import { saveFileBlob, getFileBlob, deleteFileBlob, clearFileBlobs } from './fileStore.js?v=64';
import { renderActualFile } from './fileViewer.js?v=64';
import { GAEO_GATEWAY_URL, enforceOwnerGate } from './authGate.js?v=64';
import {
  openAnimatedModal,
  closeAnimatedModal,
  attachModalDragDismiss,
  attachAdaptivePanelGesture,
  initSegmentedControl,
  initThemeSystem
} from './uiMotion.js?v=64';

const STORAGE_KEYS = {
  token: 'devconsole_gh_token',
  gwSession: 'devconsole_gw_session',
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
const SKIP_DIRS = new Set(['node_modules', '.git', 'venv', '.venv', '__pycache__', 'dist', 'build', 'target', '.next', '.idea', '.vscode']);
const RECENT_LIMIT = 10;
const NODE_W = 210;
const NODE_H = 112;

const ICONS = {
  folder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
  file: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>',
  edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>',
  link: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
  chevron: '<svg class="folder-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>',
  plus: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
  eye: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
  editLg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  selectBox: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>',
  trashLg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>'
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
  sidePanelId: null,
  checkedIds: new Set(),
  selectMode: false,
  explorerMode: 'recent',
  connectMode: false,
  confirmAction: null,
  connectSourceId: null,
  editingId: null,
  filters: { search: '', category: 'all', relevance: 'all', folder: 'all' },
  panX: 40,
  panY: 64,
  zoom: 1,
  collapsedFolders: new Set()
};

const els = {
  artWorkspaceName: document.getElementById('artWorkspaceName'),
  tabFilesBtn: document.getElementById('tabFilesBtn'),
  tabGraphBtn: document.getElementById('tabGraphBtn'),
  cacheOfflineBtn: document.getElementById('cacheOfflineBtn'),
  cacheOfflineLabel: document.getElementById('cacheOfflineLabel'),
  syncVaultBtn: document.getElementById('syncVaultBtn'),
  syncVaultLabel: document.getElementById('syncVaultLabel'),
  autoOrgBtn: document.getElementById('autoOrgBtn'),
  autoOrgLabel: document.getElementById('autoOrgLabel'),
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
  toggleFilterBtn: document.getElementById('toggleFilterBtn'),
  filterBtnLabel: document.getElementById('filterBtnLabel'),
  filterCountBadge: document.getElementById('filterCountBadge'),
  graphFilterBar: document.getElementById('graphFilterBar'),
  filterSearchInput: document.getElementById('filterSearchInput'),
  filterCategorySelect: document.getElementById('filterCategorySelect'),
  filterRelevanceSelect: document.getElementById('filterRelevanceSelect'),
  filterFolderSelect: document.getElementById('filterFolderSelect'),
  filterCountLabel: document.getElementById('filterCountLabel'),
  filterResetBtn: document.getElementById('filterResetBtn'),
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
  confirmAcceptBtn: document.getElementById('confirmAcceptBtn'),
  nodeHoverCard: document.getElementById('nodeHoverCard'),
  nodeSheetBackdrop: document.getElementById('nodeSheetBackdrop'),
  nodeBottomSheet: document.getElementById('nodeBottomSheet'),
  nodeBottomSheetBody: document.getElementById('nodeBottomSheetBody'),
  fileViewerModal: document.getElementById('fileViewerModal'),
  fileViewerTitle: document.getElementById('fileViewerTitle'),
  fileViewerMeta: document.getElementById('fileViewerMeta'),
  fileViewerDownloadBtn: document.getElementById('fileViewerDownloadBtn'),
  fileViewerEditBtn: document.getElementById('fileViewerEditBtn'),
  closeFileViewerBtn: document.getElementById('closeFileViewerBtn'),
  fileViewerBody: document.getElementById('fileViewerBody'),
  nodeSidePanel: document.getElementById('nodeSidePanel'),
  nodeSidePanelBody: document.getElementById('nodeSidePanelBody'),
  closeSidePanelBtn: document.getElementById('closeSidePanelBtn'),
  sidePanelBackdrop: document.getElementById('sidePanelBackdrop'),
  offlineLoadModal: document.getElementById('offlineLoadModal'),
  offlineLoadTitle: document.getElementById('offlineLoadTitle'),
  offlineLoadSub: document.getElementById('offlineLoadSub'),
  offlineProgressFill: document.getElementById('offlineProgressFill'),
  offlineCurrentFile: document.getElementById('offlineCurrentFile'),
  offlinePercentText: document.getElementById('offlinePercentText'),
  offlineLoadSummary: document.getElementById('offlineLoadSummary'),
  closeOfflineLoadBtn: document.getElementById('closeOfflineLoadBtn'),
  cancelOfflineLoadBtn: document.getElementById('cancelOfflineLoadBtn'),
  doneOfflineLoadBtn: document.getElementById('doneOfflineLoadBtn'),
  orgPreviewModal: document.getElementById('orgPreviewModal'),
  orgPreviewStats: document.getElementById('orgPreviewStats'),
  orgPreviewBody: document.getElementById('orgPreviewBody'),
  closeOrgPreviewBtn: document.getElementById('closeOrgPreviewBtn'),
  cancelOrgPreviewBtn: document.getElementById('cancelOrgPreviewBtn'),
  confirmOrgPreviewBtn: document.getElementById('confirmOrgPreviewBtn')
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

function loadWorkspaceData(allowLocalFallback = false) {
  let repo = state.activeRepo;
  let localArts = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
  if (allowLocalFallback && !localArts.length) {
    for (const r of state.repos) {
      if (r === repo) continue;
      const otherArts = loadJson(STORAGE_KEYS.artifactsPrefix + r, []);
      if (otherArts.length) {
        repo = r;
        state.activeRepo = r;
        localStorage.setItem(STORAGE_KEYS.activeRepo, r);
        els.artRepoSelect.value = r;
        localArts = otherArts;
        break;
      }
    }
  }
  state.folders = loadJson(STORAGE_KEYS.foldersPrefix + repo, [...DEFAULT_FOLDERS]);
  if (!state.folders.includes('General')) state.folders.unshift('General');

  state.artifacts = localArts;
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
  if (state.artifacts.length) {
    // Auto-arrange into a clean centered relevance sphere on load
    seedSpherePositionsIfNeeded();
    centerViewportOnSphere();
    wakePhysics(1.0);
  }
}

function saveAll() {
  const repo = state.activeRepo;
  saveJson(STORAGE_KEYS.foldersPrefix + repo, state.folders);
  saveJson(STORAGE_KEYS.artifactsPrefix + repo, state.artifacts);
  saveJson(STORAGE_KEYS.edgesPrefix + repo, state.edges);
}

function renderRepoSelect() {
  if (!state.repos.length) state.repos = [...DEFAULT_REPOS];
  if (!localStorage.getItem('devconsole_migrated_defaults_v2')) {
    let changed = false;
    for (const r of DEFAULT_REPOS) {
      if (!state.repos.includes(r)) {
        state.repos.push(r);
        changed = true;
      }
    }
    if (changed) saveJson(STORAGE_KEYS.repos, state.repos);
    localStorage.setItem('devconsole_migrated_defaults_v2', '1');
  }
  if (!state.repos.includes(state.activeRepo)) state.activeRepo = state.repos[0];
  els.artRepoSelect.innerHTML = state.repos
    .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r.split('/')[1] || r)}</option>`)
    .join('');
  els.artRepoSelect.value = state.activeRepo;
}

function normalizeFolderPath(raw) {
  return String(raw || 'General')
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim().slice(0, 32))
    .filter(Boolean)
    .join('/') || 'General';
}

function ensureFolderWithAncestors(folderPath) {
  const norm = normalizeFolderPath(folderPath);
  const parts = norm.split('/');
  let acc = '';
  for (const p of parts) {
    acc = acc ? `${acc}/${p}` : p;
    if (!state.folders.includes(acc)) state.folders.push(acc);
  }
  return norm;
}

function syncFolderFilterOptions() {
  if (!els.filterFolderSelect) return;
  const cur = state.filters.folder;
  const sorted = [...new Set(state.folders)].sort((a, b) => a.localeCompare(b));
  els.filterFolderSelect.innerHTML = `<option value="all">All Folders</option>` +
    sorted.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('');
  els.filterFolderSelect.value = sorted.includes(cur) ? cur : 'all';
}

function renderAll() {
  syncFolderFilterOptions();
  renderFolderTree();
  renderGraph();
  applyTransform();
  if (state.sidePanelId) {
    if (state.artifacts.some((a) => a.id === state.sidePanelId)) {
      openSidePanel(state.sidePanelId);
    } else {
      closeSidePanel();
    }
  }
}

function isAllowedDoc(name) {
  return isAllowedArtifactFile(name);
}

function openConfirm({ title, message, confirmText = 'Delete', onConfirm }) {
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmAcceptBtn.textContent = confirmText;
  state.confirmAction = onConfirm;
  openAnimatedModal(els.confirmModal, { onClose: closeConfirm });
}

function closeConfirm() {
  closeAnimatedModal(els.confirmModal);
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
  if (state.selectMode) {
    els.selectModeLabel.textContent = n > 0 ? `Cancel (${n})` : 'Cancel';
  }
  const codeCount = state.artifacts.filter((a) => a.name.includes('.') && !isAllowedDoc(a.name)).length;
  els.codeCountSpan.textContent = String(codeCount);
  els.purgeCodeBtn.classList.toggle('hidden', codeCount === 0);
  els.clearAllNodesBtn.classList.toggle('hidden', state.artifacts.length === 0);
  els.artifactCountLabel.textContent = `${state.artifacts.length} file${state.artifacts.length === 1 ? '' : 's'}`;
}

function syncNodeSelectionVisual(id) {
  const nodeEl = els.nodesLayer.querySelector(`.graph-node[data-node-id="${CSS.escape(id)}"]`);
  const isChecked = state.checkedIds.has(id);
  if (nodeEl) {
    const isHighlighted = isChecked || state.sidePanelId === id;
    nodeEl.classList.toggle('selected', isHighlighted);
    const shell = nodeEl.querySelector('.orb-shell');
    if (shell) {
      let badge = shell.querySelector('.orb-check-badge');
      if (isChecked && !badge) {
        badge = document.createElement('button');
        badge.type = 'button';
        badge.className = 'orb-check-badge';
        badge.dataset.toggleSelect = id;
        badge.title = 'Deselect';
        badge.innerHTML = ICONS.check;
        badge.addEventListener('pointerdown', (e) => e.stopPropagation());
        badge.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleNodeSelection(id);
        });
        shell.appendChild(badge);
      } else if (!isChecked && badge) {
        badge.remove();
      }
    }
  }
  const cb = els.folderTree.querySelector(`.row-select-cb[data-select-id="${CSS.escape(id)}"]`);
  if (cb) {
    cb.checked = isChecked;
    cb.closest('.recent-card')?.classList.toggle('selected-row', isChecked || state.sidePanelId === id);
  }
}

function toggleNodeSelection(id) {
  if (state.checkedIds.has(id)) state.checkedIds.delete(id);
  else state.checkedIds.add(id);
  syncNodeSelectionVisual(id);
  updateBulkBar();
  if (state.selectMode) {
    const n = state.checkedIds.size;
    updateCanvasHint(
      n > 0
        ? `${n} node${n === 1 ? '' : 's'} selected — tap Delete or Cancel to clear`
        : 'Select mode — tap nodes to select, tap Cancel to exit'
    );
  }
}

function enterSelectMode() {
  if (state.connectMode) {
    state.connectMode = false;
    state.connectSourceId = null;
    els.connectModeBtn.classList.remove('active');
    els.connectModeLabel.textContent = 'Connect';
  }
  closeSidePanel();
  hideHoverCard(true);
  state.selectMode = true;
  els.selectModeBtn.classList.add('active');
  els.selectModeBtn.querySelector('.select-icon-on')?.classList.add('hidden');
  els.selectModeBtn.querySelector('.select-icon-cancel')?.classList.remove('hidden');
  updateBulkBar();
  const n = state.checkedIds.size;
  updateCanvasHint(
    n > 0
      ? `${n} node${n === 1 ? '' : 's'} selected — tap Delete or Cancel to clear`
      : 'Select mode — tap nodes to select, tap Cancel to exit'
  );
}

function exitSelectMode({ clearSelection = true } = {}) {
  const prevChecked = [...state.checkedIds];
  state.selectMode = false;
  if (clearSelection) {
    state.checkedIds.clear();
    if (state.sidePanelId === null) state.selectedId = null;
  }
  els.selectModeBtn.classList.remove('active');
  els.selectModeBtn.querySelector('.select-icon-on')?.classList.remove('hidden');
  els.selectModeBtn.querySelector('.select-icon-cancel')?.classList.add('hidden');
  els.selectModeLabel.textContent = 'Select';
  if (!state.connectMode) updateCanvasHint('');
  for (const id of prevChecked) syncNodeSelectionVisual(id);
  updateBulkBar();
}

function deleteArtifactById(id) {
  state.artifacts = state.artifacts.filter((a) => a.id !== id);
  state.edges = state.edges.filter((e) => e.from !== id && e.to !== id);
  state.checkedIds.delete(id);
  if (state.selectedId === id) state.selectedId = null;
  deleteFileBlob(id);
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
    // Build hierarchical nested folder tree (supports branching folders like CSIT327/PD2/Docs)
    const allFolders = new Set();
    const addPath = (fp) => {
      const parts = normalizeFolderPath(fp).split('/');
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        allFolders.add(acc);
      }
    };
    state.folders.forEach(addPath);
    state.artifacts.forEach((a) => addPath(a.folder || 'General'));

    const filesByFolder = new Map();
    for (const f of allFolders) filesByFolder.set(f, []);
    for (const a of state.artifacts) {
      const f = normalizeFolderPath(a.folder || 'General');
      if (!filesByFolder.has(f)) filesByFolder.set(f, []);
      filesByFolder.get(f).push(a);
    }

    const childrenOf = (parentPath) => {
      const kids = [];
      for (const f of allFolders) {
        if (!parentPath) {
          if (!f.includes('/')) kids.push(f);
        } else if (f.startsWith(parentPath + '/') && !f.slice(parentPath.length + 1).includes('/')) {
          kids.push(f);
        }
      }
      return kids.sort((a, b) => (a === 'General' ? -1 : b === 'General' ? 1 : a.localeCompare(b)));
    };

    const totalCountUnder = (folderPath) => {
      let c = (filesByFolder.get(folderPath) || []).length;
      for (const f of allFolders) {
        if (f.startsWith(folderPath + '/')) c += (filesByFolder.get(f) || []).length;
      }
      return c;
    };

    const renderBranch = (folderPath) => {
      const items = filesByFolder.get(folderPath) || [];
      const subFolders = childrenOf(folderPath);
      const collapsed = state.collapsedFolders.has(folderPath);
      const canDelete = folderPath !== 'General';
      const leafName = folderPath.split('/').pop();
      const total = totalCountUnder(folderPath);
      return `
        <div class="folder-group" data-folder="${escapeHtml(folderPath)}">
          <div class="folder-header" data-toggle-folder="${escapeHtml(folderPath)}">
            <div class="folder-header-left">
              <span class="folder-chevron ${collapsed ? '' : 'open'}">${ICONS.chevron}</span>
              ${ICONS.folder}
              <span class="folder-name">${escapeHtml(leafName)}</span>
              <span class="folder-count">${total}</span>
            </div>
            <div class="folder-header-actions">
              <button type="button" class="icon-btn small add-subfolder-btn" data-parent-folder="${escapeHtml(folderPath)}" title="Add subfolder inside ${escapeHtml(leafName)}">${ICONS.plus}</button>
              ${canDelete ? `<button type="button" class="icon-btn small del-folder-btn" data-del-folder="${escapeHtml(folderPath)}" title="Delete folder">${ICONS.trash}</button>` : ''}
            </div>
          </div>
          ${collapsed ? '' : `
            <div class="folder-files">
              ${subFolders.length ? `<div class="folder-children">${subFolders.map(renderBranch).join('')}</div>` : ''}
              ${items.length ? items.map(renderFileRow).join('') : (!subFolders.length ? `<div style="padding:5px 8px;font-size:11.5px;color:var(--muted);">Empty folder</div>` : '')}
            </div>
          `}
        </div>
      `;
    };

    els.folderTree.innerHTML = childrenOf('').map(renderBranch).join('');
  }

  // Bind folder expand/collapse, add subfolder, & delete
  els.folderTree.querySelectorAll('[data-toggle-folder]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.del-folder-btn') || e.target.closest('.add-subfolder-btn')) return;
      const f = el.dataset.toggleFolder;
      if (state.collapsedFolders.has(f)) state.collapsedFolders.delete(f);
      else state.collapsedFolders.add(f);
      renderFolderTree();
    });
  });

  els.folderTree.querySelectorAll('.add-subfolder-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parent = btn.dataset.parentFolder;
      const child = prompt(`New subfolder inside "${parent}":`);
      if (!child || !child.trim()) return;
      const fullPath = ensureFolderWithAncestors(`${parent}/${child.trim()}`);
      state.collapsedFolders.delete(parent);
      saveAll();
      renderAll();
      showStatus(`Created subfolder "${fullPath}"`);
    });
  });

  els.folderTree.querySelectorAll('.del-folder-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const f = btn.dataset.delFolder;
      if (!confirm(`Delete folder "${f}" and any subfolders? Files inside will move to General.`)) return;
      state.artifacts.forEach((a) => {
        const af = normalizeFolderPath(a.folder || 'General');
        if (af === f || af.startsWith(f + '/')) a.folder = 'General';
      });
      state.folders = state.folders.filter((x) => x !== f && !x.startsWith(f + '/'));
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
      openFileViewer(id);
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

// ---------- Center: Double-Ring Flat Medallion Graph & Weighted Network ----------

const CAT_ICONS = {
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="13" y2="17"></line></svg>',
  sheet: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="3" y1="15" x2="21" y2="15"></line><line x1="9" y1="3" x2="9" y2="21"></line></svg>',
  slide: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>',
  media: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>'
};

function nodeCategory(a) {
  const ext = fileExt(a.name);
  if (a.mediaType === 'image' || a.mediaType === 'svg' || a.mediaType === 'video' ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'heic', 'mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    const isVid = a.mediaType === 'video' || ['mp4', 'webm', 'mov', 'm4v'].includes(ext);
    return { key: 'media', icon: isVid ? CAT_ICONS.video : CAT_ICONS.media, label: isVid ? 'Video' : (a.mediaType === 'svg' ? 'SVG' : 'Photo'), color: '#d946ef' };
  }
  if (['xls', 'xlsx', 'csv', 'tsv'].includes(ext)) {
    return { key: 'sheet', icon: CAT_ICONS.sheet, label: 'Spreadsheet', color: '#0ea5e9' };
  }
  if (['ppt', 'pptx'].includes(ext)) {
    return { key: 'slide', icon: CAT_ICONS.slide, label: 'Slides', color: '#f97316' };
  }
  if (!a.name.includes('.') || ext === 'txt' || ext === 'note') {
    return { key: 'note', icon: CAT_ICONS.note, label: 'Note', color: '#6366f1' };
  }
  return { key: 'doc', icon: CAT_ICONS.doc, label: ext === 'pdf' ? 'PDF Document' : 'Document', color: '#22c55e' };
}

function nodeLinkCount(id) {
  return state.edges.filter((e) => e.from === id || e.to === id).length;
}

function nodeOrbSize(a) {
  const links = nodeLinkCount(a.id);
  const base = a.enabled ? 46 : 40;
  return Math.min(88, base + links * 9);
}

function nodeRelevanceLabel(a, links) {
  if (!a.enabled) return 'Paused';
  if (links >= 4) return 'Core Hub';
  if (links >= 2) return 'Key Node';
  if (links === 1) return 'Linked';
  return 'Standalone';
}

function applyTransform() {
  els.graphStage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  els.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
}

function setGraphHoverFocus(nodeId) {
  const connectedNodes = new Set();
  if (nodeId) {
    connectedNodes.add(nodeId);
    for (const e of state.edges) {
      if (e.from === nodeId) connectedNodes.add(e.to);
      else if (e.to === nodeId) connectedNodes.add(e.from);
    }
  }
  els.nodesLayer.querySelectorAll('.graph-node').forEach((el) => {
    const nid = el.dataset.nodeId;
    el.classList.toggle('dimmed', !!nodeId && !connectedNodes.has(nid));
  });
  els.edgesGroup.querySelectorAll('.edge-group').forEach((g) => {
    const isLinked = !!nodeId && (g.dataset.from === nodeId || g.dataset.to === nodeId);
    g.classList.toggle('highlighted', isLinked);
    g.classList.toggle('dimmed', !!nodeId && !isLinked);
  });
}

function getVisibleArtifacts() {
  const { search, category, relevance, folder } = state.filters;
  const q = search.trim().toLowerCase();
  return state.artifacts.filter((a) => {
    if (category !== 'all' && nodeCategory(a).key !== category) return false;
    if (folder !== 'all') {
      const af = normalizeFolderPath(a.folder || 'General');
      if (af !== folder && !af.startsWith(folder + '/')) return false;
    }
    if (relevance !== 'all') {
      const links = nodeLinkCount(a.id);
      if (relevance === 'hub' && links < 3) return false;
      if (relevance === 'linked' && links < 1) return false;
      if (relevance === 'standalone' && links !== 0) return false;
    }
    if (q) {
      const hay = `${a.name} ${a.folder || ''} ${a.content || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function hasActiveFilters() {
  const f = state.filters;
  return !!(f.search.trim() || f.category !== 'all' || f.relevance !== 'all' || f.folder !== 'all');
}

function renderGraph() {
  const visible = getVisibleArtifacts();
  const visibleIds = new Set(visible.map((a) => a.id));
  els.graphEmpty.classList.toggle('hidden', state.artifacts.length > 0);
  if (els.filterCountLabel) {
    els.filterCountLabel.textContent = hasActiveFilters()
      ? `Showing ${visible.length} of ${state.artifacts.length}`
      : `${state.artifacts.length} nodes`;
  }
  if (els.toggleFilterBtn) {
    const active = hasActiveFilters();
    els.toggleFilterBtn.classList.toggle('active', active || !els.graphFilterBar.classList.contains('hidden'));
    els.filterBtnLabel.textContent = active ? `Filter (${visible.length})` : 'Filter';
    if (els.filterCountBadge) {
      els.filterCountBadge.textContent = String(visible.length);
      els.filterCountBadge.classList.toggle('hidden', !active);
    }
  }
  renderEdges(visibleIds);

  els.nodesLayer.innerHTML = visible.map((a) => {
    const isChecked = state.checkedIds.has(a.id);
    const sel = isChecked || state.sidePanelId === a.id ? 'selected' : '';
    const src = state.connectSourceId === a.id ? 'connect-source' : '';
    const dis = !a.enabled ? 'disabled-node' : '';
    const connCount = nodeLinkCount(a.id);
    const hubCls = connCount >= 3 ? 'is-hub' : '';
    const cat = nodeCategory(a);
    const size = nodeOrbSize(a);
    const ext = fileExt(a.name).toUpperCase().slice(0, 4);
    const badgeText = connCount > 0 ? String(connCount) : ext;
    const innerVisual = a.mediaDataUrl
      ? `<img src="${escapeHtml(a.mediaDataUrl)}" alt="${escapeHtml(a.name)}" />`
      : cat.icon;

    return `
      <div class="graph-node orb-node cat-${cat.key} ${hubCls} ${sel} ${src} ${dis}" data-node-id="${escapeHtml(a.id)}" style="left:${a.x}px;top:${a.y}px;">
        <div class="orb-shell" style="width:${size}px;height:${size}px;">
          <div class="orb-sphere ${a.mediaType === 'svg' ? 'is-svg' : ''}">
            ${innerVisual}
          </div>
          ${isChecked ? `<button type="button" class="orb-check-badge" data-toggle-select="${escapeHtml(a.id)}" title="Deselect">${ICONS.check}</button>` : ''}
          <span class="orb-mini-badge" title="${connCount > 0 ? `${connCount} link(s)` : ext}">${escapeHtml(badgeText)}</span>
        </div>
      </div>
    `;
  }).join('');

  els.nodesLayer.querySelectorAll('.graph-node').forEach((nodeEl) => {
    bindNodeInteraction(nodeEl);
  });

  els.nodesLayer.querySelectorAll('.orb-check-badge').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNodeSelection(btn.dataset.toggleSelect);
    });
  });
}

function renderEdges(visibleIds = null) {
  const byId = new Map(state.artifacts.map((a) => [a.id, a]));
  const defs = [];
  const parts = [];

  for (let i = 0; i < state.edges.length; i++) {
    const edge = state.edges[i];
    if (visibleIds && (!visibleIds.has(edge.from) || !visibleIds.has(edge.to))) continue;
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b) continue;

    const rA = nodeOrbSize(a) / 2;
    const rB = nodeOrbSize(b) / 2;
    // Pure circular medallion: center is exact (x + r, y + r)
    const x1 = a.x + rA;
    const y1 = a.y + rA;
    const x2 = b.x + rB;
    const y2 = b.y + rB;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const padStart = Math.min(rA + 5, dist / 3);
    const padEnd = Math.min(rB + 5, dist / 3);
    const sx = x1 + (dx / dist) * padStart;
    const sy = y1 + (dy / dist) * padStart;
    const ex = x2 - (dx / dist) * padEnd;
    const ey = y2 - (dy / dist) * padEnd;

    const combinedLinks = nodeLinkCount(a.id) + nodeLinkCount(b.id);
    const isStrong = combinedLinks >= 5 || /references|depends|core/i.test(edge.label || '');
    const strokeW = Math.min(4.2, 1.15 + Math.max(0, combinedLinks - 2) * 0.42);
    const catA = nodeCategory(a);
    const catB = nodeCategory(b);
    const gradId = `eg-${i}-${edge.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    defs.push(`
      <linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}">
        <stop offset="0%" stop-color="${catA.color}" stop-opacity="${isStrong ? '0.88' : '0.42'}" />
        <stop offset="100%" stop-color="${catB.color}" stop-opacity="${isStrong ? '0.88' : '0.42'}" />
      </linearGradient>
    `);

    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const label = (edge.label || 'relates to').slice(0, 22);
    const labelW = Math.max(46, label.length * 6 + 14);

    parts.push(`
      <g class="edge-group" data-edge-id="${escapeHtml(edge.id)}" data-from="${escapeHtml(a.id)}" data-to="${escapeHtml(b.id)}" data-grad-id="${gradId}">
        <line class="edge-path" x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}"
          stroke="url(#${gradId})" stroke-width="${strokeW.toFixed(2)}" data-edge-hit="${escapeHtml(edge.id)}" />
        <circle class="edge-endpoint-dot edge-dot-start" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${isStrong ? 3 : 2.2}" fill="${catA.color}" />
        <circle class="edge-endpoint-dot edge-dot-end" cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="${isStrong ? 3 : 2.2}" fill="${catB.color}" />
        <g class="edge-label-wrap">
          <rect class="edge-label-bg" x="${(mx - labelW / 2).toFixed(1)}" y="${(my - 9.5).toFixed(1)}" width="${labelW}" height="19" data-edge-hit="${escapeHtml(edge.id)}" />
          <text class="edge-label-text" x="${mx.toFixed(1)}" y="${my.toFixed(1)}">${escapeHtml(label)}</text>
        </g>
      </g>
    `);
  }

  els.edgesGroup.innerHTML = `<defs>${defs.join('')}</defs>${parts.join('')}`;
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

// ---------- Node Details: Desktop Hover Card + Mobile Bottom Sheet + File Viewer ----------

let hoverHideTimer = null;
let activeViewerObjectUrl = null;
let activeViewerId = null;
let activeViewerAbort = null;
let activeViewerCleanups = [];

function isTouchDevice() {
  return window.matchMedia('(hover: none)').matches || window.innerWidth <= 820;
}

function renderNodeDetailHtml(item) {
  const cat = nodeCategory(item);
  const links = nodeLinkCount(item.id);
  const rel = nodeRelevanceLabel(item, links);
  const isChecked = state.checkedIds.has(item.id);
  const snippet = (item.content || '').replace(/\s+/g, ' ').trim().slice(0, 170) || 'No notes yet.';
  const thumb = item.mediaDataUrl
    ? `<div class="detail-thumb"><img src="${escapeHtml(item.mediaDataUrl)}" alt="${escapeHtml(item.name)}" /></div>`
    : '';

  return `
    <div class="detail-head">
      <span class="detail-orb-dot" style="background:${cat.color};box-shadow:0 0 10px ${cat.color};"></span>
      <div class="detail-head-text">
        <div class="detail-title" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
        <div class="detail-badges">
          <span class="detail-pill">${escapeHtml(cat.label)}</span>
          <span class="detail-pill">${escapeHtml(item.folder || 'General')}</span>
          <span class="detail-pill">${escapeHtml(rel)} (${links})</span>
        </div>
      </div>
    </div>
    ${thumb}
    <div class="detail-actions detail-icon-bar">
      <button type="button" class="primary-btn detail-icon-btn detail-view-btn" data-did="${escapeHtml(item.id)}" title="View actual file" aria-label="View actual file">${ICONS.eye}</button>
      <button type="button" class="secondary-btn detail-icon-btn detail-edit-btn" data-did="${escapeHtml(item.id)}" title="Edit notes" aria-label="Edit notes">${ICONS.editLg}</button>
      <button type="button" class="secondary-btn detail-icon-btn detail-select-btn ${isChecked ? 'active-select' : ''}" data-did="${escapeHtml(item.id)}" title="${isChecked ? 'Deselect' : 'Select'}" aria-label="${isChecked ? 'Deselect' : 'Select'}">${ICONS.selectBox}</button>
      <button type="button" class="secondary-btn detail-icon-btn danger-btn detail-del-btn" data-did="${escapeHtml(item.id)}" title="Delete" aria-label="Delete">${ICONS.trashLg}</button>
    </div>
  `;
}

function wireDetailActions(container) {
  container.querySelector('.detail-view-btn')?.addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.did;
    hideHoverCard(true);
    closeBottomSheet();
    closeSidePanel();
    openFileViewer(id);
  });
  container.querySelector('.detail-edit-btn')?.addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.did;
    hideHoverCard(true);
    closeBottomSheet();
    closeSidePanel();
    openInspector(id);
  });
  container.querySelector('.detail-select-btn')?.addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.did;
    hideHoverCard(true);
    closeBottomSheet();
    closeSidePanel();
    if (!state.selectMode && !state.checkedIds.has(id)) {
      enterSelectMode();
    }
    toggleNodeSelection(id);
  });
  container.querySelector('.detail-del-btn')?.addEventListener('click', (e) => {
    const id = e.currentTarget.dataset.did;
    const item = state.artifacts.find((a) => a.id === id);
    hideHoverCard(true);
    closeBottomSheet();
    closeSidePanel();
    if (!item) return;
    openConfirm({
      title: `Delete "${item.name}"?`,
      message: 'This will remove the artifact and any connections linked to it.',
      confirmText: 'Delete',
      onConfirm: () => {
        deleteArtifactById(id);
        showStatus(`Deleted "${item.name}"`);
      }
    });
  });
}

function showHoverCard(id, anchorEl) {
  clearTimeout(hoverHideTimer);
  const item = state.artifacts.find((a) => a.id === id);
  if (!item) return;
  els.nodeHoverCard.innerHTML = renderNodeDetailHtml(item);
  wireDetailActions(els.nodeHoverCard);
  els.nodeHoverCard.classList.remove('hidden');

  const rect = anchorEl.getBoundingClientRect();
  const cardW = 280;
  const cardH = els.nodeHoverCard.offsetHeight || 220;
  let left = rect.right + 12;
  if (left + cardW > window.innerWidth - 12) left = Math.max(12, rect.left - cardW - 12);
  let top = Math.max(12, Math.min(window.innerHeight - cardH - 12, rect.top - 12));
  els.nodeHoverCard.style.left = `${Math.round(left)}px`;
  els.nodeHoverCard.style.top = `${Math.round(top)}px`;
}

function hideHoverCard(immediate = false) {
  clearTimeout(hoverHideTimer);
  if (immediate) {
    els.nodeHoverCard.classList.add('hidden');
    return;
  }
  hoverHideTimer = setTimeout(() => {
    els.nodeHoverCard.classList.add('hidden');
  }, 190);
}

els.nodeHoverCard.addEventListener('pointerenter', () => clearTimeout(hoverHideTimer));
els.nodeHoverCard.addEventListener('pointerleave', () => hideHoverCard(false));

function openSidePanel(id) {
  const item = state.artifacts.find((a) => a.id === id);
  if (!item) return;
  const prevSideId = state.sidePanelId;
  state.sidePanelId = id;
  state.selectedId = id;
  const byId = new Map(state.artifacts.map((a) => [a.id, a]));
  const relatedEdges = state.edges.filter((e) => e.from === id || e.to === id);
  const connChips = relatedEdges.map((e) => {
    const otherId = e.from === id ? e.to : e.from;
    const other = byId.get(otherId);
    if (!other) return '';
    const oCat = nodeCategory(other);
    return `<button type="button" class="side-conn-chip" data-jump-id="${escapeHtml(other.id)}"><span class="side-conn-dot" style="background:${oCat.color};"></span><span>${escapeHtml(other.name)}</span></button>`;
  }).filter(Boolean).join('');

  els.nodeSidePanelBody.innerHTML = `
    ${renderNodeDetailHtml(item)}
    <div>
      <div class="side-section-label">Connected Nodes (${relatedEdges.length})</div>
      ${connChips ? `<div class="side-conn-list">${connChips}</div>` : '<div style="font-size:13px;color:var(--muted);">No links yet — tap Connect or Auto-Link.</div>'}
    </div>
    <div>
      <div class="side-section-label">Notes &amp; Content</div>
      <div class="side-notes-box">${escapeHtml(item.content || 'Empty note.')}</div>
    </div>
  `;
  wireDetailActions(els.nodeSidePanelBody);
  els.nodeSidePanelBody.querySelectorAll('.side-conn-chip').forEach((btn) => {
    btn.addEventListener('click', () => openSidePanel(btn.dataset.jumpId));
  });
  clearTimeout(els.nodeSidePanel._closeT);
  els.nodeSidePanel.classList.remove('hidden', 'is-closing');
  els.sidePanelBackdrop?.classList.remove('hidden', 'is-closing');
  void els.nodeSidePanel.offsetWidth;
  requestAnimationFrame(() => {
    els.nodeSidePanel.classList.add('is-open');
    els.sidePanelBackdrop?.classList.add('is-open');
  });
  if (prevSideId && prevSideId !== id) syncNodeSelectionVisual(prevSideId);
  syncNodeSelectionVisual(id);
  setGraphHoverFocus(id);
}

function closeSidePanel() {
  const prevSideId = state.sidePanelId;
  state.sidePanelId = null;
  state.selectedId = null;
  clearTimeout(els.nodeSidePanel._closeT);
  els.nodeSidePanel.classList.remove('is-open');
  els.sidePanelBackdrop?.classList.remove('is-open');
  els.nodeSidePanel.classList.add('is-closing');
  els.nodeSidePanel._closeT = setTimeout(() => {
    if (!els.nodeSidePanel.classList.contains('is-open')) {
      els.nodeSidePanel.classList.add('hidden');
      els.nodeSidePanel.classList.remove('is-closing');
      els.sidePanelBackdrop?.classList.add('hidden');
    }
  }, 240);
  if (prevSideId) syncNodeSelectionVisual(prevSideId);
  setGraphHoverFocus(null);
}

els.closeSidePanelBtn.addEventListener('click', closeSidePanel);
els.sidePanelBackdrop?.addEventListener('click', closeSidePanel);

function openBottomSheet(id) {
  openSidePanel(id);
}

function closeBottomSheet() {
  els.nodeSheetBackdrop.classList.add('hidden');
}

els.nodeSheetBackdrop.addEventListener('click', (e) => {
  if (e.target === els.nodeSheetBackdrop) closeBottomSheet();
});

function mimeForExt(ext, fallback = 'application/octet-stream') {
  const map = {
    pdf: 'application/pdf',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    csv: 'text/csv',
    tsv: 'text/tab-separated-values',
    txt: 'text/plain',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime'
  };
  return map[ext] || fallback;
}

function remoteFilePathForArtifact(a, encrypted) {
  const safeId = String(a.id || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `.gaeo-vault/files/${safeId}.${encrypted ? 'enc' : 'bin'}`;
}

async function fetchGitHubFileBytes(repo, path, headers) {
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, { headers });
  if (!res.ok) return null;
  const meta = await res.json();
  if (meta.content) {
    return base64ToBytes(meta.content);
  }
  // Files > 1MB return empty content in Contents API — fetch via Git Blobs API
  if (meta.sha) {
    const blobRes = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${meta.sha}`, { headers });
    if (blobRes.ok) {
      const bJson = await blobRes.json();
      if (bJson.content) return base64ToBytes(bJson.content);
    }
  }
  return null;
}

async function uploadArtifactBlobToVault(a, blob, headers) {
  if (!blob || blob.size > 15 * 1024 * 1024) return false; // 15 MB GitHub safety cap
  const encrypted = !!state.vaultPass;
  const path = remoteFilePathForArtifact(a, encrypted);
  const apiUrl = `https://api.github.com/repos/${state.syncRepo}/contents/${path}`;

  // Check if already uploaded so we get sha (or skip re-uploading unchanged binary)
  let sha = null;
  const headRes = await fetch(apiUrl, { headers });
  if (headRes.ok) {
    const existing = await headRes.json();
    sha = existing.sha;
    if (a.remoteFilePath === path && existing.size > 0) return true;
  }

  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  let contentB64 = '';
  if (encrypted) {
    const env = await encryptBinaryBytes(rawBytes, state.vaultPass);
    contentB64 = encodeBase64Utf8(JSON.stringify(env));
  } else {
    contentB64 = bytesToBase64(rawBytes);
  }

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `chore(vault): sync file ${a.name}`,
      content: contentB64,
      ...(sha ? { sha } : {})
    })
  });
  if (!putRes.ok) return false;
  a.remoteFilePath = path;
  a.fileMime = blob.type || mimeForExt(fileExt(a.name));
  return true;
}

async function ensureArtifactBlob(item) {
  const stored = await getFileBlob(item.id);
  if (stored?.blob) return stored.blob;

  if (!navigator.onLine || !state.token || !state.syncRepo) return null;

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${state.token}`,
    'X-GitHub-Api-Version': '2022-11-28'
  };

  const candidates = [];
  if (item.remoteFilePath) candidates.push(item.remoteFilePath);
  const encPath = remoteFilePathForArtifact(item, true);
  const binPath = remoteFilePathForArtifact(item, false);
  if (!candidates.includes(encPath)) candidates.push(encPath);
  if (!candidates.includes(binPath)) candidates.push(binPath);

  for (const path of candidates) {
    const bytes = await fetchGitHubFileBytes(state.syncRepo, path, headers).catch(() => null);
    if (!bytes) continue;
    let finalBytes = bytes;
    if (path.endsWith('.enc')) {
      const env = JSON.parse(new TextDecoder().decode(bytes));
      finalBytes = await decryptBinaryBytes(env, state.vaultPass);
      if (!finalBytes) continue;
    }
    const mime = item.fileMime || mimeForExt(fileExt(item.name));
    const blob = new Blob([finalBytes], { type: mime });
    try {
      const f = new File([blob], item.name, { type: mime });
      await saveFileBlob(item.id, f);
    } catch {
      await saveFileBlob(item.id, blob);
    }
    return blob;
  }
  return null;
}

function closeFileViewer() {
  if (activeViewerAbort) {
    activeViewerAbort.abort();
    activeViewerAbort = null;
  }
  for (const fn of activeViewerCleanups) {
    try { fn(); } catch { /* noop */ }
  }
  activeViewerCleanups = [];
  closeAnimatedModal(els.fileViewerModal, {
    afterClose: () => {
      els.fileViewerBody.innerHTML = '';
      if (activeViewerObjectUrl) {
        URL.revokeObjectURL(activeViewerObjectUrl);
        activeViewerObjectUrl = null;
      }
    }
  });
  activeViewerId = null;
}

async function openFileViewer(id) {
  const item = state.artifacts.find((a) => a.id === id);
  if (!item) return;

  if (activeViewerAbort) activeViewerAbort.abort();
  for (const fn of activeViewerCleanups) {
    try { fn(); } catch { /* noop */ }
  }
  activeViewerCleanups = [];
  if (activeViewerObjectUrl) {
    URL.revokeObjectURL(activeViewerObjectUrl);
    activeViewerObjectUrl = null;
  }

  const abortCtrl = new AbortController();
  activeViewerAbort = abortCtrl;
  activeViewerId = id;

  const cat = nodeCategory(item);
  els.fileViewerTitle.textContent = item.name;
  els.fileViewerTitle.title = item.name;
  els.fileViewerMeta.textContent = `${cat.label} · ${item.folder || 'General'}`;
  els.fileViewerBody.innerHTML = '<div class="viewer-loading">Loading file...</div>';
  els.fileViewerDownloadBtn.classList.add('hidden');
  openAnimatedModal(els.fileViewerModal, { onClose: closeFileViewer });

  let blob = null;
  try {
    blob = await ensureArtifactBlob(item);
  } catch (err) {
    if (!abortCtrl.signal.aborted) {
      els.fileViewerBody.innerHTML = `<div class="viewer-empty-msg">${escapeHtml(err.message)}</div>`;
    }
    return;
  }
  if (abortCtrl.signal.aborted) return;

  if (blob) {
    activeViewerObjectUrl = URL.createObjectURL(blob);
    els.fileViewerDownloadBtn.href = activeViewerObjectUrl;
    els.fileViewerDownloadBtn.download = item.name;
    els.fileViewerDownloadBtn.classList.remove('hidden');
  }

  await renderActualFile({
    item,
    blob,
    objectUrl: activeViewerObjectUrl,
    container: els.fileViewerBody,
    signal: abortCtrl.signal,
    registerCleanup: (fn) => activeViewerCleanups.push(fn),
    onAttachFile: async (file) => {
      await saveFileBlob(item.id, file);
      item.fileMime = file.type || mimeForExt(fileExt(item.name));
      saveAll();
      openFileViewer(item.id);
      // Also upload to private sync repo in background if connected
      if (navigator.onLine && state.token && state.syncRepo) {
        const headers = {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${state.token}`,
          'X-GitHub-Api-Version': '2022-11-28'
        };
        const repoCheck = await fetch(`https://api.github.com/repos/${state.syncRepo}`, { headers }).catch(() => null);
        const meta = repoCheck?.ok ? await repoCheck.json().catch(() => null) : null;
        if (meta?.private === true) {
          const ok = await uploadArtifactBlobToVault(item, file, headers).catch(() => false);
          if (ok) saveAll();
        }
      }
    }
  });
}

els.closeFileViewerBtn.addEventListener('click', closeFileViewer);
els.fileViewerEditBtn.addEventListener('click', () => {
  const id = activeViewerId;
  closeFileViewer();
  if (id) openInspector(id);
});

function bindNodeInteraction(nodeEl) {
  const id = nodeEl.dataset.nodeId;
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;
  let modeTap = null; // { mode: 'select' | 'connect', pointerId, x, y }

  // Desktop hover opens floating details card & highlights connected edges
  nodeEl.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || isTouchDevice() || dragging || state.selectMode) return;
    setGraphHoverFocus(id);
    const sphere = nodeEl.querySelector('.orb-shell') || nodeEl;
    showHoverCard(id, sphere);
  });
  nodeEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || isTouchDevice()) return;
    setGraphHoverFocus(state.sidePanelId || null);
    hideHoverCard(false);
  });

  nodeEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (activePointers.size >= 1) {
      // Second finger arrived — cancel single-node drag/tap so pinch-zoom takes over cleanly
      modeTap = null;
      if (dragging) {
        dragging = false;
        if (physics.dragId === id) physics.dragId = null;
      }
      return;
    }
    const item = state.artifacts.find((a) => a.id === id);
    if (!item) return;

    if (state.connectMode) {
      modeTap = { mode: 'connect', pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }

    if (state.selectMode || e.shiftKey) {
      modeTap = { mode: 'select', pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }

    e.stopPropagation();
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    origX = item.x;
    origY = item.y;
    physics.dragId = id;
    wakePhysics(1.0);
    nodeEl.setPointerCapture(e.pointerId);
  });

  nodeEl.addEventListener('pointermove', (e) => {
    if (modeTap && modeTap.pointerId === e.pointerId) {
      if (activePointers.size >= 2 || Math.hypot(e.clientX - modeTap.x, e.clientY - modeTap.y) > 10) {
        modeTap = null;
      }
      return;
    }
    if (!dragging) return;
    if (activePointers.size >= 2) {
      dragging = false;
      if (physics.dragId === id) physics.dragId = null;
      try { nodeEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
      return;
    }
    const dx = (e.clientX - startX) / state.zoom;
    const dy = (e.clientY - startY) / state.zoom;
    if (Math.hypot(dx, dy) > 4) {
      moved = true;
      hideHoverCard(true);
    }
    const item = state.artifacts.find((a) => a.id === id);
    if (!item) return;
    item.x = Math.max(80, Math.min(4680, origX + dx));
    item.y = Math.max(80, Math.min(3480, origY + dy));
    const vel = physics.vel.get(id);
    if (vel) { vel.vx = 0; vel.vy = 0; }
    wakePhysics(0.85);
    updateGraphPositionsInPlace();
  });

  const cancelNodePointer = (e) => {
    if (modeTap && modeTap.pointerId === e.pointerId) modeTap = null;
    if (dragging) {
      dragging = false;
      if (physics.dragId === id) physics.dragId = null;
      try { nodeEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    }
  };

  nodeEl.addEventListener('pointercancel', cancelNodePointer);

  nodeEl.addEventListener('pointerup', (e) => {
    if (modeTap && modeTap.pointerId === e.pointerId) {
      const tap = modeTap;
      modeTap = null;
      if (activePointers.size <= 1 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 10) {
        if (tap.mode === 'connect') {
          handleConnectTap(id);
        } else if (tap.mode === 'select') {
          toggleNodeSelection(id);
        }
      }
      return;
    }
    if (!dragging) return;
    dragging = false;
    if (physics.dragId === id) physics.dragId = null;
    try { nodeEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    if (moved) {
      wakePhysics(0.75);
      saveAll();
    } else {
      hideHoverCard(true);
      openSidePanel(id);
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
  wakePhysics(1.1);
}

function updateCanvasHint(text) {
  if (text) {
    els.canvasHint.textContent = text;
    els.canvasHint.classList.remove('hidden');
  } else {
    els.canvasHint.classList.add('hidden');
  }
}

// Viewport pan (1 finger / drag) + two-finger pinch-to-zoom on mobile
const activePointers = new Map();
let panning = false;
let panStarted = false;
let panThreshold = 0;
let panStartX = 0;
let panStartY = 0;
let panOrigX = 0;
let panOrigY = 0;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let pinchStageAnchorX = 0;
let pinchStageAnchorY = 0;

function getPinchMetrics() {
  const pts = [...activePointers.values()];
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  const dist = Math.hypot(dx, dy) || 1;
  const midX = (pts[0].x + pts[1].x) / 2;
  const midY = (pts[0].y + pts[1].y) / 2;
  return { dist, midX, midY };
}

els.graphViewport.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.canvas-toolbar') || e.target.closest('.node-hover-card')) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    panning = false;
    panStarted = false;
    hideHoverCard(true);
    const rect = els.graphViewport.getBoundingClientRect();
    const { dist, midX, midY } = getPinchMetrics();
    pinchStartDist = dist;
    pinchStartZoom = state.zoom;
    pinchStageAnchorX = (midX - rect.left - state.panX) / state.zoom;
    pinchStageAnchorY = (midY - rect.top - state.panY) / state.zoom;
    return;
  }

  const onNode = !!e.target.closest('.graph-node');
  if (onNode && !state.selectMode && !state.connectMode) return;
  panning = true;
  panStarted = !onNode;
  panThreshold = onNode ? 9 : 0;
  panStartX = e.clientX;
  panStartY = e.clientY;
  panOrigX = state.panX;
  panOrigY = state.panY;
  // Don't capture pointer when starting on a node in select/connect mode so nodeEl receives pointerup for clean taps
  if (!onNode) {
    els.graphViewport.setPointerCapture(e.pointerId);
  }
});

els.graphViewport.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  if (activePointers.size === 2 && pinchStartDist > 0) {
    const rect = els.graphViewport.getBoundingClientRect();
    const { dist, midX, midY } = getPinchMetrics();
    const nextZoom = Math.min(2.6, Math.max(0.15, Number((pinchStartZoom * (dist / pinchStartDist)).toFixed(3))));
    state.zoom = nextZoom;
    state.panX = (midX - rect.left) - pinchStageAnchorX * nextZoom;
    state.panY = (midY - rect.top) - pinchStageAnchorY * nextZoom;
    applyTransform();
    return;
  }

  if (!panning) return;
  const dx = e.clientX - panStartX;
  const dy = e.clientY - panStartY;
  if (!panStarted) {
    if (Math.hypot(dx, dy) < panThreshold) return;
    panStarted = true;
  }
  state.panX = panOrigX + dx;
  state.panY = panOrigY + dy;
  applyTransform();
});

function releaseViewportPointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchStartDist = 0;
  if (panning && activePointers.size === 0) {
    panning = false;
    panStarted = false;
    try { els.graphViewport.releasePointerCapture(e.pointerId); } catch { /* noop */ }
  }
}

els.graphViewport.addEventListener('pointerup', releaseViewportPointer);
els.graphViewport.addEventListener('pointercancel', releaseViewportPointer);

els.graphViewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = els.graphViewport.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const stageX = (mx - state.panX) / state.zoom;
  const stageY = (my - state.panY) / state.zoom;
  const factor = e.deltaY < 0 ? 1.1 : 0.91;
  const nextZoom = Math.min(2.6, Math.max(0.15, Number((state.zoom * factor).toFixed(3))));
  state.zoom = nextZoom;
  state.panX = mx - stageX * nextZoom;
  state.panY = my - stageY * nextZoom;
  applyTransform();
}, { passive: false });

// ---------- Force-Directed Spherical Layout (~3x Wider Spacing) & Sticky Elastic Physics ----------

const GRAPH_CX = 2400;
const GRAPH_CY = 1800;

const physics = {
  vel: new Map(),
  dragId: null,
  energy: 0,
  rafId: null,
  saveTimer: null
};

function buildAdjacency() {
  const adj = new Map();
  for (const a of state.artifacts) adj.set(a.id, new Set());
  for (const e of state.edges) {
    if (adj.has(e.from) && adj.has(e.to)) {
      adj.get(e.from).add(e.to);
      adj.get(e.to).add(e.from);
    }
  }
  return adj;
}

// Compute relevance-based target distance (~3x wider & airy): more shared connections = closer together
function edgeTargetDistance(a, b, adj) {
  const setA = adj.get(a.id) || new Set();
  const setB = adj.get(b.id) || new Set();
  let mutual = 0;
  for (const n of setA) if (setB.has(n)) mutual++;
  const degScore = Math.min(3, (setA.size + setB.size) / 3);
  const relevance = 1 + mutual * 1.4 + degScore; // ~1 (weak) to ~7+ (core cluster)
  const minClearance = (nodeOrbSize(a) + nodeOrbSize(b)) / 2 + 170;
  const target = Math.max(minClearance, 720 - relevance * 72);
  const stiffness = Math.min(0.085, 0.026 + relevance * 0.009);
  return { target, stiffness };
}

function centerViewportOnSphere() {
  const vw = els.graphViewport.clientWidth || window.innerWidth || 900;
  const vh = els.graphViewport.clientHeight || (window.innerHeight - 90) || 620;
  const visible = getVisibleArtifacts();
  const list = visible.length ? visible : state.artifacts;
  if (!list.length) {
    state.zoom = 0.6;
    state.panX = Math.round(vw / 2 - GRAPH_CX * state.zoom);
    state.panY = Math.round(vh / 2 - GRAPH_CY * state.zoom);
    applyTransform();
    return;
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const a of list) {
    const size = nodeOrbSize(a);
    if (a.x < minX) minX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.x + size > maxX) maxX = a.x + size;
    if (a.y + size > maxY) maxY = a.y + size;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const spanW = Math.max(260, maxX - minX + 180);
  const spanH = Math.max(260, maxY - minY + 200);
  const fitZoom = Math.max(0.18, Math.min(1.0, Math.min(vw / spanW, vh / spanH) * 0.92));
  state.zoom = Number(fitZoom.toFixed(2));
  state.panX = Math.round(vw / 2 - cx * state.zoom);
  state.panY = Math.round(vh / 2 - cy * state.zoom);
  applyTransform();
}

function seedSpherePositions(forceReset = false) {
  if (!state.artifacts.length) return;
  const sorted = [...state.artifacts].sort((a, b) => nodeLinkCount(b.id) - nodeLinkCount(a.id));
  const n = sorted.length;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const maxR = Math.min(1320, 340 + Math.sqrt(n) * 215);

  sorted.forEach((a, i) => {
    const rNode = nodeOrbSize(a) / 2;
    const outOfSphere = Math.hypot((a.x + rNode) - GRAPH_CX, (a.y + rNode) - GRAPH_CY) > 1650;
    if (!forceReset && !outOfSphere) return;
    if (n === 1) {
      a.x = GRAPH_CX - rNode;
      a.y = GRAPH_CY - rNode;
    } else {
      const frac = Math.sqrt((i + 0.5) / n);
      const r = 190 + frac * maxR;
      const theta = i * goldenAngle;
      a.x = Math.round(GRAPH_CX + Math.cos(theta) * r - rNode);
      a.y = Math.round(GRAPH_CY + Math.sin(theta) * r - rNode);
    }
    physics.vel.set(a.id, { vx: 0, vy: 0 });
  });
}

function seedSpherePositionsIfNeeded() {
  if (!state.artifacts.length) return;
  // Migrate nodes that are still clustered around the old 1400x1000 or top-left origin into the wider 2400x1800 sphere
  const avgDistFromCenter = state.artifacts.reduce((acc, a) => acc + Math.hypot(a.x - GRAPH_CX, a.y - GRAPH_CY), 0) / state.artifacts.length;
  if (avgDistFromCenter > 900 || avgDistFromCenter < 120) {
    seedSpherePositions(true);
    saveAll();
    renderGraph();
  }
}

function updateGraphPositionsInPlace() {
  const byId = new Map(state.artifacts.map((a) => [a.id, a]));

  els.nodesLayer.querySelectorAll('.graph-node').forEach((el) => {
    const item = byId.get(el.dataset.nodeId);
    if (!item) return;
    el.style.left = `${item.x.toFixed(1)}px`;
    el.style.top = `${item.y.toFixed(1)}px`;
  });

  els.edgesGroup.querySelectorAll('.edge-group').forEach((g) => {
    const a = byId.get(g.dataset.from);
    const b = byId.get(g.dataset.to);
    if (!a || !b) return;
    const rA = nodeOrbSize(a) / 2;
    const rB = nodeOrbSize(b) / 2;
    const x1 = a.x + rA;
    const y1 = a.y + rA;
    const x2 = b.x + rB;
    const y2 = b.y + rB;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const padStart = Math.min(rA + 5, dist / 3);
    const padEnd = Math.min(rB + 5, dist / 3);
    const sx = x1 + (dx / dist) * padStart;
    const sy = y1 + (dy / dist) * padStart;
    const ex = x2 - (dx / dist) * padEnd;
    const ey = y2 - (dy / dist) * padEnd;
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;

    const line = g.querySelector('.edge-path');
    if (line) {
      line.setAttribute('x1', sx.toFixed(1));
      line.setAttribute('y1', sy.toFixed(1));
      line.setAttribute('x2', ex.toFixed(1));
      line.setAttribute('y2', ey.toFixed(1));
    }
    const dotS = g.querySelector('.edge-dot-start');
    if (dotS) { dotS.setAttribute('cx', sx.toFixed(1)); dotS.setAttribute('cy', sy.toFixed(1)); }
    const dotE = g.querySelector('.edge-dot-end');
    if (dotE) { dotE.setAttribute('cx', ex.toFixed(1)); dotE.setAttribute('cy', ey.toFixed(1)); }
    const rect = g.querySelector('.edge-label-bg');
    if (rect) {
      const w = Number(rect.getAttribute('width') || 54);
      rect.setAttribute('x', (mx - w / 2).toFixed(1));
      rect.setAttribute('y', (my - 9.5).toFixed(1));
    }
    const txt = g.querySelector('.edge-label-text');
    if (txt) { txt.setAttribute('x', mx.toFixed(1)); txt.setAttribute('y', my.toFixed(1)); }

    const grad = els.edgesGroup.querySelector(`#${CSS.escape(g.dataset.gradId || '')}`);
    if (grad) {
      grad.setAttribute('x1', sx.toFixed(1));
      grad.setAttribute('y1', sy.toFixed(1));
      grad.setAttribute('x2', ex.toFixed(1));
      grad.setAttribute('y2', ey.toFixed(1));
    }
  });
}

function stepPhysics() {
  const nodes = state.artifacts;
  if (nodes.length < 2) {
    physics.rafId = null;
    return;
  }

  const byId = new Map();
  const adj = buildAdjacency();
  const forces = new Map();
  for (const a of nodes) {
    byId.set(a.id, a);
    forces.set(a.id, { fx: 0, fy: 0 });
    if (!physics.vel.has(a.id)) physics.vel.set(a.id, { vx: 0, vy: 0 });
  }

  // 1. Repulsion & spacious non-overlap (~3x wider separation)
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const rA = nodeOrbSize(a) / 2;
      const rB = nodeOrbSize(b) / 2;
      const dx = (b.x + rB) - (a.x + rA);
      const dy = (b.y + rB) - (a.y + rA);
      const dist = Math.hypot(dx, dy) || 0.5;
      const nx = dx / dist;
      const ny = dy / dist;

      const repulse = Math.min(48, 175000 / (dist * dist + 3400));
      const minGap = rA + rB + 170;
      const overlapPush = dist < minGap ? (minGap - dist) * 0.2 : 0;
      const totalPush = repulse + overlapPush;

      forces.get(a.id).fx -= nx * totalPush;
      forces.get(a.id).fy -= ny * totalPush;
      forces.get(b.id).fx += nx * totalPush;
      forces.get(b.id).fy += ny * totalPush;
    }
  }

  // 2. Sticky elastic spring forces along edges (distance = inverse relevance)
  for (const e of state.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const rA = nodeOrbSize(a) / 2;
    const rB = nodeOrbSize(b) / 2;
    const dx = (b.x + rB) - (a.x + rA);
    const dy = (b.y + rB) - (a.y + rA);
    const dist = Math.hypot(dx, dy) || 1;
    const { target, stiffness } = edgeTargetDistance(a, b, adj);
    const pull = (dist - target) * stiffness;
    const fx = (dx / dist) * pull;
    const fy = (dy / dist) * pull;

    forces.get(a.id).fx += fx;
    forces.get(a.id).fy += fy;
    forces.get(b.id).fx -= fx;
    forces.get(b.id).fy -= fy;
  }

  // 3. Wide spherical / ring centering gravity
  const ringRadius = Math.min(1150, 440 + Math.sqrt(nodes.length) * 185);
  for (const a of nodes) {
    const deg = adj.get(a.id)?.size || 0;
    const rNode = nodeOrbSize(a) / 2;
    const dx = (a.x + rNode) - GRAPH_CX;
    const dy = (a.y + rNode) - GRAPH_CY;
    const dist = Math.hypot(dx, dy) || 1;
    const f = forces.get(a.id);

    if (deg === 0) {
      const ringErr = dist - ringRadius;
      f.fx -= (dx / dist) * ringErr * 0.022;
      f.fy -= (dy / dist) * ringErr * 0.022;
    } else {
      const gravity = 0.008 + Math.min(0.018, deg * 0.003);
      f.fx -= dx * gravity;
      f.fy -= dy * gravity;
    }
  }

  // 4. Integrate velocities with smooth floating damping
  let totalMotion = 0;
  const damping = physics.dragId ? 0.8 : 0.85;
  for (const a of nodes) {
    if (a.id === physics.dragId) continue;
    const v = physics.vel.get(a.id);
    const f = forces.get(a.id);
    v.vx = (v.vx + f.fx * 0.55) * damping;
    v.vy = (v.vy + f.fy * 0.55) * damping;
    const speed = Math.hypot(v.vx, v.vy);
    if (speed > 38) {
      v.vx = (v.vx / speed) * 38;
      v.vy = (v.vy / speed) * 38;
    }
    a.x = Math.max(80, Math.min(4680, a.x + v.vx));
    a.y = Math.max(80, Math.min(3480, a.y + v.vy));
    totalMotion += speed;
  }

  updateGraphPositionsInPlace();
  physics.energy = Math.max(0, physics.energy * 0.985);

  const avgSpeed = totalMotion / Math.max(1, nodes.length);
  if (physics.dragId || avgSpeed > 0.16 || physics.energy > 0.08) {
    physics.rafId = requestAnimationFrame(stepPhysics);
  } else {
    physics.rafId = null;
    clearTimeout(physics.saveTimer);
    physics.saveTimer = setTimeout(() => {
      for (const a of state.artifacts) {
        a.x = Math.round(a.x);
        a.y = Math.round(a.y);
      }
      saveAll();
    }, 250);
  }
}

function wakePhysics(energy = 0.85) {
  physics.energy = Math.max(physics.energy, energy);
  if (!physics.rafId && state.artifacts.length >= 2) {
    physics.rafId = requestAnimationFrame(stepPhysics);
  }
}

// Arrange nodes into a relevance-driven spherical ring and let physics settle them smoothly
function autoArrangeLayout() {
  if (!state.artifacts.length) return;
  seedSpherePositions(true);
  renderAll();
  centerViewportOnSphere();
  wakePhysics(1.4);
  showStatus('Arranged nodes into a relevance sphere');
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
    const gwSession = (localStorage.getItem(STORAGE_KEYS.gwSession) || '').trim();
    if (navigator.onLine && (gwSession || state.fastKey)) {
      const added = await aiAutoLinkWithModel();
      showStatus(added > 0 ? `AI added ${added} connection(s) and organized folders.` : 'AI checked all artifacts — connections are up to date.');
    } else {
      const added = localSmartAutoLink();
      showStatus(added > 0 ? `Smart offline scan added ${added} connection(s).` : 'No new keyword matches found. Unlock GAEO Cloud AI to enable AI auto-linking.');
    }
    saveAll();
    renderAll();
    wakePhysics(1.3);
  } catch (err) {
    const fallbackAdded = localSmartAutoLink();
    saveAll();
    renderAll();
    wakePhysics(1.3);
    showStatus(`AI link failed (${err.message}); local scan added ${fallbackAdded} link(s).`);
  } finally {
    els.aiConnectBtn.disabled = false;
    els.aiConnectLabel.textContent = 'Auto-Link';
  }
}

function resolveFastEndpoint() {
  const gwSession = (localStorage.getItem(STORAGE_KEYS.gwSession) || '').trim();
  if (gwSession) return { provider: 'cloudflare', key: gwSession, err: null };
  const key = String(state.fastKey || '').trim().replace(/^["']|["']$/g, '');
  if (!key) return { provider: state.fastProvider, key: '', err: 'No AI gateway session or API key configured' };
  if (/^(ghp_|github_pat_|gho_|ghu_)/i.test(key)) {
    return { provider: state.fastProvider, key, err: 'Fast Key looks like a GitHub token — unlock GAEO with your password or use a Groq/Gemini key' };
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
  if (ep.provider === 'cloudflare') {
    const res = await fetch(`${GAEO_GATEWAY_URL}/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ep.key}` },
      body: JSON.stringify({
        model: 'cf/qwen-3.8-27b',
        effort: 'medium',
        mode: 'ask',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data?.error || `Cloud AI ${res.status}`);
    raw = data.text || '';
  } else if (ep.provider === 'gemini') {
    const body = JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] });
    let geminiCandidates = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
    let lastStatus = 404;
    let succeeded = false;
    const attempt = async (m) => {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(ep.key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });
      if (res.ok) {
        const data = await res.json();
        raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
        return 'ok';
      }
      lastStatus = res.status;
      if (res.status === 401 || res.status === 403) throw new Error('Invalid Gemini key in Settings');
      return [404, 429, 500, 502, 503].includes(res.status) ? 'retry' : 'err';
    };
    for (const m of geminiCandidates) {
      const r = await attempt(m);
      if (r === 'ok') { succeeded = true; break; }
      if (r === 'err') break;
    }
    if (!succeeded && [404, 429, 500, 502, 503].includes(lastStatus)) {
      const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(ep.key)}`).catch(() => null);
      if (listRes?.ok) {
        const ld = await listRes.json();
        const avail = (ld.models || [])
          .filter((x) => Array.isArray(x.supportedGenerationMethods) && x.supportedGenerationMethods.includes('generateContent'))
          .map((x) => String(x.name || '').replace(/^models\//, ''))
          .filter((n) => /^gemini-/i.test(n) && !/embedding|tts|image|imagen|veo|live|audio/i.test(n));
        for (const m of avail.slice(0, 4)) {
          if (geminiCandidates.includes(m)) continue;
          const r = await attempt(m);
          if (r === 'ok') { succeeded = true; break; }
          if (r === 'err') break;
        }
      }
    }
    if (!succeeded) throw new Error(`Gemini ${lastStatus}`);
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
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'about', 'file', 'folder', 'type', 'size',
    'modified', 'notes', 'document', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'tsv', 'ppt', 'pptx', 'txt', 'rtf',
    'general', 'specs', 'architecture', 'copy', 'final', 'draft', 'new', 'old', 'v1', 'v2', 'v3', 'rev', 'edit',
    'add', 'summary', 'key', 'points', 'here', 'unknown', 'kb', 'mb', 'bytes'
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

  openAnimatedModal(els.inspectorModal, { onClose: closeInspector });
  setTimeout(() => els.nodeNameInput.focus(), 80);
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
  closeAnimatedModal(els.inspectorModal);
  state.editingId = null;
}

// ---------- Event Bindings ----------

els.artRepoSelect.addEventListener('change', () => {
  state.activeRepo = els.artRepoSelect.value;
  localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  closeSidePanel();
  exitSelectMode({ clearSelection: true });
  state.connectSourceId = null;
  loadWorkspaceData();
  if (state.token && navigator.onLine) {
    syncVaultWithGitHub('pull');
  }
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
  const name = prompt('New folder or nested path (e.g. CSIT327 or CSIT327/PD2):');
  if (!name || !name.trim()) return;
  const fullPath = ensureFolderWithAncestors(name);
  saveAll();
  renderAll();
  showStatus(`Created folder "${fullPath}"`);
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
      const newId = 'art-' + (now + i) + '-' + Math.random().toString(36).slice(2, 6);
      state.artifacts.unshift({
        id: newId,
        name: file.name,
        folder: targetFolder,
        content: built.content,
        mediaType: built.mediaType,
        mediaMime: built.mediaMime,
        mediaDataUrl: built.mediaDataUrl,
        enabled: true,
        addedAt: now + i,
        x: GRAPH_CX - 68 + Math.round((Math.random() - 0.5) * 260),
        y: GRAPH_CY - 30 + Math.round((Math.random() - 0.5) * 260)
      });
      saveFileBlob(newId, file);
      added++;
    } catch { skipped++; }
  }
  els.uploadFileInput.value = '';
  saveAll();
  renderAll();
  if (added > 0) {
    centerViewportOnSphere();
    wakePhysics(1.2);
    if (navigator.onLine && state.token && state.syncRepo) {
      syncVaultWithGitHub('sync');
    }
  }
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

    // Preserve nested subfolder hierarchy from the imported directory (up to 4 levels deep)
    const dirParts = parts.slice(0, -1).slice(0, 4);
    const folderPath = ensureFolderWithAncestors(dirParts.length ? dirParts.join('/') : 'General');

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
        saveFileBlob(existing.id, file);
      } else {
        const idx = state.artifacts.length;
        const newId = 'art-' + (now + i) + '-' + Math.random().toString(36).slice(2, 6);
        state.artifacts.unshift({
          id: newId,
          name: file.name,
          folder: folderPath,
          content: built.content,
          mediaType: built.mediaType,
          mediaMime: built.mediaMime,
          mediaDataUrl: built.mediaDataUrl,
          enabled: true,
          addedAt: now + i,
          x: 60 + (idx % 3) * 200,
          y: 80 + Math.floor(idx / 3) * 150
        });
        saveFileBlob(newId, file);
      }
      imported++;
    } catch { skipped++; }
  }

  els.uploadFolderInput.value = '';
  if (imported > 0) {
    autoArrangeLayout();
    showStatus(`Linked ${imported} document/media artifact(s) (ignored ${skipped} code/md/other files).`);
    if (navigator.onLine && state.token && state.syncRepo) {
      syncVaultWithGitHub('sync');
    }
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
  renderAll();
});

els.deselectAllBtn.addEventListener('click', () => {
  if (state.selectMode) {
    exitSelectMode({ clearSelection: true });
  } else {
    state.checkedIds.clear();
    renderAll();
  }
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
      for (const id of toDrop) deleteFileBlob(id);
      if (toDrop.has(state.selectedId)) state.selectedId = null;
      if (toDrop.has(state.sidePanelId)) closeSidePanel();
      exitSelectMode({ clearSelection: true });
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
      clearFileBlobs();
      saveAll();
      renderAll();
      showStatus('Cleared all nodes — ready to re-import.');
    }
  });
});

els.selectModeBtn.addEventListener('click', () => {
  if (state.selectMode) {
    exitSelectMode({ clearSelection: true });
  } else {
    enterSelectMode();
  }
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

function mergeVaultDataIntoState(remoteData) {
  if (!remoteData || !Array.isArray(remoteData.artifacts)) return 0;
  const beforeCount = state.artifacts.length;

  // Union folders
  const folderSet = new Set(state.folders);
  for (const f of (remoteData.folders || [])) {
    if (f) folderSet.add(f);
  }
  state.folders = [...folderSet];
  if (!state.folders.includes('General')) state.folders.unshift('General');

  // Merge artifacts by id (keep all local + all remote, preserving remoteFilePath/mediaDataUrl)
  const byId = new Map();
  for (const a of state.artifacts) byId.set(a.id, { ...a });
  let addedFromRemote = 0;
  for (const r of remoteData.artifacts) {
    if (!r?.id) continue;
    const local = byId.get(r.id);
    if (!local) {
      byId.set(r.id, { ...r });
      addedFromRemote++;
    } else {
      byId.set(r.id, {
        ...r,
        ...local,
        remoteFilePath: local.remoteFilePath || r.remoteFilePath,
        fileMime: local.fileMime || r.fileMime,
        mediaDataUrl: local.mediaDataUrl || r.mediaDataUrl,
        content: (local.content && local.content.length >= (r.content || '').length) ? local.content : (r.content || local.content)
      });
    }
  }
  state.artifacts = [...byId.values()];

  // Merge edges (deduplicate by from/to pair)
  const edgeKeys = new Set(state.edges.map((e) => `${e.from}|${e.to}`));
  for (const e of (remoteData.edges || [])) {
    if (!e?.from || !e?.to) continue;
    const k1 = `${e.from}|${e.to}`;
    const k2 = `${e.to}|${e.from}`;
    if (!edgeKeys.has(k1) && !edgeKeys.has(k2) && byId.has(e.from) && byId.has(e.to)) {
      state.edges.push(e);
      edgeKeys.add(k1);
    }
  }
  return addedFromRemote || Math.max(0, state.artifacts.length - beforeCount);
}

async function syncVaultWithGitHub(mode = 'sync') {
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
    const repoCheck = await fetch(`https://api.github.com/repos/${state.syncRepo}`, { headers, cache: 'no-store' });
    if (!repoCheck.ok) {
      throw new Error(`Sync repo "${state.syncRepo}" not found or inaccessible (${repoCheck.status})`);
    }
    const repoMeta = await repoCheck.json();
    if (repoMeta.private !== true) {
      throw new Error(`Blocked for your security: "${state.syncRepo}" is PUBLIC. Set a PRIVATE Sync Repo in Settings.`);
    }

    const getRes = await fetch(apiUrl, { headers, cache: 'no-store' });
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

    const hasRemoteNodes = !!(remoteData && Array.isArray(remoteData.artifacts) && remoteData.artifacts.length > 0);
    if (mode === 'pull') {
      if (hasRemoteNodes) {
        const mergedNew = mergeVaultDataIntoState(remoteData);
        localStorage.setItem('devconsole_vault_ts_' + state.activeRepo, String(remoteData.updatedAt || Date.now()));
        seedSpherePositionsIfNeeded();
        saveAll();
        renderAll();
        centerViewportOnSphere();
        wakePhysics(1.0);
        if (mergedNew > 0 || state.artifacts.length > 0) {
          showStatus(`Synced ${state.artifacts.length} artifact(s) from ${state.syncRepo}`);
        }
      } else if (!state.artifacts.length) {
        // Active workspace is empty — check other configured workspaces so nodes never seem "gone"
        for (const otherRepo of state.repos) {
          if (otherRepo === state.activeRepo) continue;
          const otherPath = vaultPathForRepo(otherRepo);
          const otherRes = await fetch(`https://api.github.com/repos/${state.syncRepo}/contents/${otherPath}`, { headers, cache: 'no-store' });
          if (otherRes.ok) {
            const oJson = await otherRes.json();
            if (oJson?.content) {
              const oEnv = JSON.parse(decodeBase64Utf8(oJson.content));
              const oData = await decryptVaultPayload(oEnv, state.vaultPass).catch(() => null);
              if (oData && Array.isArray(oData.artifacts) && oData.artifacts.length) {
                state.activeRepo = otherRepo;
                localStorage.setItem(STORAGE_KEYS.activeRepo, otherRepo);
                renderRepoSelect();
                state.folders = Array.isArray(oData.folders) && oData.folders.length ? oData.folders : [...DEFAULT_FOLDERS];
                state.artifacts = oData.artifacts;
                state.edges = Array.isArray(oData.edges) ? oData.edges : [];
                localStorage.setItem('devconsole_vault_ts_' + otherRepo, String(oData.updatedAt || Date.now()));
                els.artWorkspaceName.textContent = otherRepo;
                seedSpherePositionsIfNeeded();
                saveAll();
                renderAll();
                centerViewportOnSphere();
                wakePhysics(1.0);
                showStatus(`Loaded ${state.artifacts.length} synced artifact(s) from ${otherRepo.split('/')[1] || otherRepo}`);
                break;
              }
            }
          }
        }
      }
      return;
    }

    // Two-way merge BEFORE pushing so tapping Sync on phone ALWAYS pulls new files uploaded on PC!
    let pulledCount = 0;
    if (hasRemoteNodes) {
      pulledCount = mergeVaultDataIntoState(remoteData);
      if (pulledCount > 0) {
        seedSpherePositionsIfNeeded();
        saveAll();
        renderAll();
        centerViewportOnSphere();
        wakePhysics(1.0);
      }
    }

    // Never overwrite or create an empty remote vault when tapping Sync on an empty workspace
    if (!state.artifacts.length) {
      await syncVaultWithGitHub('pull');
      if (!state.artifacts.length) showStatus('No artifacts in this workspace yet — upload files or switch workspace.');
      return;
    }

    // Sync raw binary files (PDFs, PPTX, DOCX, XLSX, images, videos) to private repo so mobile can render actual files
    let syncedBinaries = 0;
    const targetExt = state.vaultPass ? '.enc' : '.bin';
    const pendingUploads = [];
    for (const a of state.artifacts) {
      if (a.remoteFilePath && a.remoteFilePath.endsWith(targetExt)) continue;
      const stored = await getFileBlob(a.id);
      if (stored?.blob) pendingUploads.push({ artifact: a, blob: stored.blob });
    }
    for (let i = 0; i < pendingUploads.length; i++) {
      const { artifact, blob } = pendingUploads[i];
      showStatus(`Syncing file ${i + 1}/${pendingUploads.length}: ${artifact.name}`, 0);
      const ok = await uploadArtifactBlobToVault(artifact, blob, headers).catch(() => false);
      if (ok) syncedBinaries++;
    }
    if (syncedBinaries > 0) saveAll();

    // Push merged vault (end-to-end AES-256-GCM encrypted when Vault Passphrase is set)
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
    const parts = [];
    if (pulledCount > 0) parts.push(`pulled ${pulledCount} new`);
    if (syncedBinaries > 0) parts.push(`uploaded ${syncedBinaries} file${syncedBinaries === 1 ? '' : 's'}`);
    const extra = parts.length ? ` (${parts.join(', ')})` : '';
    showStatus(`Synced ${state.artifacts.length} artifact(s)${extra}.`);
  } catch (err) {
    if (mode !== 'pull' || /passphrase|Blocked/i.test(err.message)) {
      showStatus(err.message, 6000);
    }
  } finally {
    els.syncVaultBtn.disabled = false;
    els.syncVaultLabel.textContent = 'Sync';
  }
}

els.syncVaultBtn.addEventListener('click', () => syncVaultWithGitHub('sync'));

els.connectModeBtn.addEventListener('click', () => {
  state.connectMode = !state.connectMode;
  state.connectSourceId = null;
  if (state.connectMode && state.selectMode) {
    exitSelectMode({ clearSelection: true });
  }
  els.connectModeBtn.classList.toggle('active', state.connectMode);
  els.connectModeLabel.textContent = state.connectMode ? 'Connecting...' : 'Connect';
  updateCanvasHint(state.connectMode ? 'Connect mode active — tap two nodes to link them' : '');
  renderGraph();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (state.selectMode) {
    exitSelectMode({ clearSelection: true });
  } else if (state.connectMode) {
    state.connectMode = false;
    state.connectSourceId = null;
    els.connectModeBtn.classList.remove('active');
    els.connectModeLabel.textContent = 'Connect';
    updateCanvasHint('');
    renderGraph();
  } else if (state.sidePanelId) {
    closeSidePanel();
  }
});

els.autoLayoutBtn.addEventListener('click', autoArrangeLayout);
els.aiConnectBtn.addEventListener('click', runAutoConnect);

els.toggleFilterBtn.addEventListener('click', () => {
  els.graphFilterBar.classList.toggle('hidden');
  els.toggleFilterBtn.classList.toggle('active', hasActiveFilters() || !els.graphFilterBar.classList.contains('hidden'));
  if (!els.graphFilterBar.classList.contains('hidden')) els.filterSearchInput.focus();
});
els.filterSearchInput.addEventListener('input', () => {
  state.filters.search = els.filterSearchInput.value;
  renderGraph();
});
els.filterCategorySelect.addEventListener('change', () => {
  state.filters.category = els.filterCategorySelect.value;
  renderGraph();
});
els.filterRelevanceSelect.addEventListener('change', () => {
  state.filters.relevance = els.filterRelevanceSelect.value;
  renderGraph();
});
els.filterFolderSelect.addEventListener('change', () => {
  state.filters.folder = els.filterFolderSelect.value;
  renderGraph();
});
els.filterResetBtn.addEventListener('click', () => {
  state.filters = { search: '', category: 'all', relevance: 'all', folder: 'all' };
  els.filterSearchInput.value = '';
  els.filterCategorySelect.value = 'all';
  els.filterRelevanceSelect.value = 'all';
  els.filterFolderSelect.value = 'all';
  renderGraph();
});

els.zoomInBtn.addEventListener('click', () => {
  state.zoom = Math.min(2.6, Number((state.zoom + 0.12).toFixed(2)));
  applyTransform();
});
els.zoomOutBtn.addEventListener('click', () => {
  state.zoom = Math.max(0.15, Number((state.zoom - 0.12).toFixed(2)));
  applyTransform();
});
els.resetViewBtn.addEventListener('click', () => {
  centerViewportOnSphere();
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
    state.artifacts.unshift({
      id: 'art-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name,
      folder,
      enabled,
      content,
      addedAt: Date.now(),
      x: GRAPH_CX - 68 + Math.round((Math.random() - 0.5) * 220),
      y: GRAPH_CY - 30 + Math.round((Math.random() - 0.5) * 220)
    });
  }

  saveAll();
  closeInspector();
  renderAll();
  wakePhysics(1.0);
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

// ---------- Offline Preload All (Download & Cache Every Artifact + Viewers) ----------

const OFFLINE_VIEWER_LIBS = [
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  'https://cdn.jsdelivr.net/npm/docx-preview@0.1.15/dist/docx-preview.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
];

let offlineLoadCancelled = false;
let offlineLoadRunning = false;

function closeOfflineLoadModal() {
  if (offlineLoadRunning) offlineLoadCancelled = true;
  closeAnimatedModal(els.offlineLoadModal);
}

async function runOfflinePreloadAll() {
  if (!state.artifacts.length) {
    showStatus('No artifacts in this workspace to load offline.');
    return;
  }
  offlineLoadCancelled = false;
  offlineLoadRunning = true;

  els.offlineLoadTitle.textContent = 'Loading Artifacts for Offline';
  els.offlineLoadSub.textContent = navigator.onLine
    ? 'Downloading all files and document viewers to this device for 100% offline access...'
    : 'You are currently offline — checking which files are already cached on this device...';
  els.offlineProgressFill.style.width = '0%';
  els.offlineCurrentFile.textContent = 'Preparing viewers...';
  els.offlinePercentText.textContent = '0%';
  els.offlineLoadSummary.classList.add('hidden');
  els.offlineLoadSummary.textContent = '';
  els.cancelOfflineLoadBtn.classList.remove('hidden');
  els.doneOfflineLoadBtn.classList.add('hidden');
  openAnimatedModal(els.offlineLoadModal, { onClose: closeOfflineLoadModal });

  const totalSteps = state.artifacts.length + (navigator.onLine ? 1 : 0);
  let doneSteps = 0;
  const updateProgress = (label) => {
    const pct = totalSteps > 0 ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : 100;
    els.offlineProgressFill.style.width = `${pct}%`;
    els.offlinePercentText.textContent = `${pct}%`;
    els.offlineCurrentFile.textContent = label;
  };

  // Step 1: Pre-cache PDF/DOCX/PPTX/XLSX viewer libraries so documents render with zero internet
  if (navigator.onLine && 'caches' in window) {
    updateProgress('Caching PDF, Word, Slides & Excel viewers...');
    try {
      const libCache = await caches.open('gaeo-offline-libs-v1');
      await Promise.all(
        OFFLINE_VIEWER_LIBS.map(async (url) => {
          const hit = await libCache.match(url);
          if (!hit) {
            const res = await fetch(url, { mode: 'cors' }).catch(() => null);
            if (res && res.ok) await libCache.put(url, res.clone());
          }
        })
      );
    } catch { /* non-fatal */ }
    doneSteps++;
    updateProgress('Viewers cached');
  }

  // Step 2: Check / download every artifact binary into IndexedDB
  let alreadyCached = 0;
  let downloaded = 0;
  let textOnly = 0;
  let unavailable = 0;

  for (let i = 0; i < state.artifacts.length; i++) {
    if (offlineLoadCancelled) break;
    const item = state.artifacts[i];
    updateProgress(`${i + 1}/${state.artifacts.length}: ${item.name}`);

    const stored = await getFileBlob(item.id).catch(() => null);
    if (stored?.blob) {
      alreadyCached++;
    } else if (!item.remoteFilePath && !item.mediaDataUrl && item.content) {
      // Pure text note — already stored in localStorage
      textOnly++;
    } else if (navigator.onLine) {
      const blob = await ensureArtifactBlob(item).catch(() => null);
      if (blob) downloaded++;
      else if (item.mediaDataUrl || item.content) textOnly++;
      else unavailable++;
    } else {
      if (item.mediaDataUrl || item.content) textOnly++;
      else unavailable++;
    }

    doneSteps++;
    updateProgress(`${i + 1}/${state.artifacts.length}: ${item.name}`);
  }

  offlineLoadRunning = false;
  els.cancelOfflineLoadBtn.classList.add('hidden');
  els.doneOfflineLoadBtn.classList.remove('hidden');

  if (offlineLoadCancelled) {
    els.offlineLoadTitle.textContent = 'Offline Load Cancelled';
    els.offlineLoadSummary.textContent = `Saved ${downloaded} new file(s) before cancelling (${alreadyCached + textOnly} already ready offline).`;
  } else {
    els.offlineLoadTitle.textContent = 'Ready for Offline';
    els.offlineProgressFill.style.width = '100%';
    els.offlinePercentText.textContent = '100%';
    els.offlineCurrentFile.textContent = 'All files processed';
    const readyCount = downloaded + alreadyCached + textOnly;
    const parts = [];
    if (downloaded) parts.push(`${downloaded} downloaded`);
    if (alreadyCached) parts.push(`${alreadyCached} already cached`);
    if (textOnly) parts.push(`${textOnly} notes/inline ready`);
    if (unavailable) parts.push(`${unavailable} need PC sync first`);
    els.offlineLoadSummary.textContent = `${readyCount} of ${state.artifacts.length} artifact(s) ready to open offline (${parts.join(' · ')}).`;
  }
  els.offlineLoadSummary.classList.remove('hidden');
}

els.cacheOfflineBtn?.addEventListener('click', runOfflinePreloadAll);
els.closeOfflineLoadBtn?.addEventListener('click', closeOfflineLoadModal);
els.cancelOfflineLoadBtn?.addEventListener('click', closeOfflineLoadModal);
els.doneOfflineLoadBtn?.addEventListener('click', closeOfflineLoadModal);

// ---------- Auto-Organize (Auto Folders + Naming + Branching + Confirmation Summary) ----------

let pendingOrgPlan = null;

const ORG_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'about', 'into', 'file', 'files',
  'doc', 'docs', 'pdf', 'pptx', 'docx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'final',
  'copy', 'new', 'draft', 'version', 'rev', 'img', 'image', 'screenshot', 'screen', 'chat', 'uploads'
]);

function titleCaseWord(w) {
  if (!w) return '';
  if (/^[A-Z0-9]{2,5}$/.test(w)) return w;
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

function tokenizeArtifactForOrg(a) {
  const raw = `${a.name || ''} ${(a.content || '').slice(0, 320)}`;
  return raw
    .replace(/\.[a-z0-9]{1,5}\b/gi, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !ORG_STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w));
}

function fallbackCategoryFolder(a) {
  const ext = fileExt(a.name || '');
  if (a.mediaType === 'image' || a.mediaType === 'svg' || a.mediaType === 'video' || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'mp4', 'webm', 'mov'].includes(ext)) {
    return 'Visual Media';
  }
  if (['ppt', 'pptx'].includes(ext)) return 'Presentations';
  if (['xls', 'xlsx', 'csv', 'tsv'].includes(ext)) return 'Data & Sheets';
  if (['pdf', 'doc', 'docx', 'rtf'].includes(ext)) return 'Documents';
  return 'Notes & Specs';
}

function buildLocalOrgPlan() {
  const items = state.artifacts;
  const docFreq = new Map();
  const itemTokens = new Map();

  for (const a of items) {
    const uniq = [...new Set(tokenizeArtifactForOrg(a).map((t) => t.toLowerCase()))];
    itemTokens.set(a.id, uniq);
    for (const t of uniq) docFreq.set(t, (docFreq.get(t) || 0) + 1);
  }

  // Group files that share a specific topic keyword (appears in 2..60% of files)
  const assignments = new Map();
  const topicBuckets = new Map();

  for (const a of items) {
    const tokens = itemTokens.get(a.id) || [];
    let bestTopic = null;
    let bestScore = 0;
    for (const t of tokens) {
      const df = docFreq.get(t) || 0;
      if (df >= 2 && df <= Math.max(2, Math.ceil(items.length * 0.65))) {
        const inName = (a.name || '').toLowerCase().includes(t) ? 3 : 1;
        const score = df * inName + (t.length >= 5 ? 1 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestTopic = t;
        }
      }
    }
    const folderName = bestTopic ? `${titleCaseWord(bestTopic)} Hub` : fallbackCategoryFolder(a);
    assignments.set(a.id, folderName);
    if (!topicBuckets.has(folderName)) topicBuckets.set(folderName, []);
    topicBuckets.get(folderName).push(a);
  }

  // Build smart branches: link hub file inside each folder to its siblings + cross-folder keyword matches
  const existingKeys = new Set(state.edges.map((e) => `${e.from}|${e.to}`));
  const branches = [];
  const addBranch = (from, to, label) => {
    if (!from || !to || from === to) return;
    const k1 = `${from}|${to}`;
    const k2 = `${to}|${from}`;
    if (existingKeys.has(k1) || existingKeys.has(k2)) return;
    existingKeys.add(k1);
    branches.push({ from, to, label });
  };

  for (const [folderName, list] of topicBuckets.entries()) {
    if (list.length < 2) continue;
    // Hub = richest content or PDF/DOCX/PPTX spec
    const sorted = [...list].sort((x, y) => (y.content?.length || 0) - (x.content?.length || 0));
    const hub = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const child = sorted[i];
      const ext = fileExt(child.name || '');
      const label = ['ppt', 'pptx'].includes(ext)
        ? 'slides for'
        : (['xls', 'xlsx', 'csv'].includes(ext)
          ? 'data for'
          : (child.mediaType === 'image' || child.mediaType === 'video' ? 'visual for' : `in ${folderName.replace(/\s+Hub$/, '')}`));
      addBranch(hub.id, child.id, label);
    }
  }

  return { assignments, branches, source: 'Smart Local Organizer' };
}

async function buildAiOrgPlan() {
  const gwSession = (localStorage.getItem(STORAGE_KEYS.gwSession) || '').trim();
  const cleanKey = String(state.fastKey || '').trim().replace(/^["']|["']$/g, '');
  if (!navigator.onLine || (!gwSession && (!cleanKey || /^(ghp_|github_pat_)/i.test(cleanKey)))) return null;

  const manifest = state.artifacts.map((a) => ({
    id: a.id,
    name: a.name,
    folder: a.folder || 'General',
    type: a.mediaType || fileExt(a.name || '') || 'note',
    snippet: String(a.content || '').replace(/\s+/g, ' ').trim().slice(0, 140)
  }));

  const prompt = `Organize these workspace artifacts into clean, logical, auto-named folders (2 to 6 folders max) and propose helpful graph branches/connections between related files.
Return STRICT JSON ONLY (no markdown fences) in this exact format:
{"assignments":[{"id":"...","folder":"Clean Folder Name"}],"branches":[{"from":"id1","to":"id2","label":"2-3 word relation"}]}

Artifacts:
${JSON.stringify(manifest)}`;

  let rawText = '';
  if (gwSession) {
    const res = await fetch(`${GAEO_GATEWAY_URL}/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${gwSession}` },
      body: JSON.stringify({
        model: 'cf/qwen-3.8-27b',
        effort: 'medium',
        mode: 'ask',
        temperature: 0.2,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    rawText = data.text || '';
  } else if (cleanKey.startsWith('AIza')) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    rawText = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  } else if (cleanKey.startsWith('gsk_')) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cleanKey}` },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.2,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    rawText = data.choices?.[0]?.message?.content || '';
  } else {
    return null;
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  const parsed = JSON.parse(jsonMatch[0]);
  const validIds = new Set(state.artifacts.map((a) => a.id));
  const assignments = new Map();
  for (const row of (parsed.assignments || [])) {
    if (validIds.has(row.id) && typeof row.folder === 'string' && row.folder.trim()) {
      assignments.set(row.id, row.folder.trim().slice(0, 32));
    }
  }
  for (const a of state.artifacts) {
    if (!assignments.has(a.id)) assignments.set(a.id, a.folder || fallbackCategoryFolder(a));
  }

  const existingKeys = new Set(state.edges.map((e) => `${e.from}|${e.to}`));
  const branches = [];
  for (const b of (parsed.branches || [])) {
    if (!validIds.has(b.from) || !validIds.has(b.to) || b.from === b.to) continue;
    const k1 = `${b.from}|${b.to}`;
    const k2 = `${b.to}|${b.from}`;
    if (existingKeys.has(k1) || existingKeys.has(k2)) continue;
    existingKeys.add(k1);
    branches.push({ from: b.from, to: b.to, label: String(b.label || 'relates to').trim().slice(0, 28) });
  }
  return { assignments, branches, source: 'AI Auto-Organizer' };
}

function openOrgPreviewModal(plan) {
  pendingOrgPlan = plan;
  const byFolder = new Map();
  let movedCount = 0;

  for (const a of state.artifacts) {
    const nextFolder = plan.assignments.get(a.id) || a.folder || 'General';
    const prevFolder = a.folder || 'General';
    const moved = nextFolder !== prevFolder;
    if (moved) movedCount++;
    if (!byFolder.has(nextFolder)) byFolder.set(nextFolder, []);
    byFolder.get(nextFolder).push({ artifact: a, prevFolder, nextFolder, moved });
  }

  const folderEntries = [...byFolder.entries()].sort((a, b) => b[1].length - a[1].length);
  els.orgPreviewStats.textContent = `${plan.source} · ${state.artifacts.length} file(s) → ${folderEntries.length} folder(s) · ${movedCount} moved · ${plan.branches.length} new branch(es)`;

  const byId = new Map(state.artifacts.map((a) => [a.id, a]));
  const foldersHtml = folderEntries.map(([folderName, rows]) => `
    <div class="org-folder-card">
      <div class="org-folder-head">
        <span class="org-folder-name">${ICONS.folder}<span>${escapeHtml(folderName)}</span></span>
        <span class="org-folder-count">${rows.length} file${rows.length === 1 ? '' : 's'}</span>
      </div>
      ${rows.map((r) => `
        <div class="org-file-row">
          <span class="org-file-name" title="${escapeHtml(r.artifact.name)}">${escapeHtml(r.artifact.name)}</span>
          <span class="org-file-move ${r.moved ? 'moved' : ''}">${r.moved ? `${escapeHtml(r.prevFolder)} → ${escapeHtml(r.nextFolder)}` : 'Unchanged'}</span>
        </div>
      `).join('')}
    </div>
  `).join('');

  const branchesHtml = plan.branches.length
    ? `
      <div>
        <div class="org-section-title">Proposed New Branches (${plan.branches.length})</div>
        <div class="org-branch-list">
          ${plan.branches.slice(0, 24).map((b) => {
      const a1 = byId.get(b.from);
      const a2 = byId.get(b.to);
      return `
              <div class="org-branch-row">
                <span>${escapeHtml(a1?.name || b.from)}</span>
                <span class="org-branch-label">${escapeHtml(b.label)}</span>
                <span>${escapeHtml(a2?.name || b.to)}</span>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `
    : `<div class="help-text">No additional branches needed — existing graph connections already cover these links.</div>`;

  els.orgPreviewBody.innerHTML = `
    <div>
      <div class="org-section-title">Proposed Folder Structure (${folderEntries.length})</div>
      <div style="display:flex;flex-direction:column;gap:8px;">${foldersHtml}</div>
    </div>
    ${branchesHtml}
  `;
  openAnimatedModal(els.orgPreviewModal, { onClose: closeOrgPreviewModal });
}

function closeOrgPreviewModal() {
  pendingOrgPlan = null;
  closeAnimatedModal(els.orgPreviewModal);
}

function applyOrgPlan() {
  if (!pendingOrgPlan) return;
  const plan = pendingOrgPlan;
  closeOrgPreviewModal();

  const newFolders = new Set(['General']);
  for (const a of state.artifacts) {
    const nextFolder = plan.assignments.get(a.id) || a.folder || 'General';
    a.folder = nextFolder;
    newFolders.add(nextFolder);
  }
  state.folders = [...newFolders];

  for (const b of plan.branches) {
    state.edges.push({
      id: 'edge-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      from: b.from,
      to: b.to,
      label: b.label || 'relates to'
    });
  }

  // Group nodes cleanly by folder around the graph center so branches look structured
  const groups = new Map();
  for (const a of state.artifacts) {
    const f = a.folder || 'General';
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f).push(a);
  }
  const groupList = [...groups.values()];
  const ringR = Math.max(240, groupList.length * 75);
  groupList.forEach((nodes, gIdx) => {
    const angle = (gIdx / Math.max(1, groupList.length)) * Math.PI * 2 - Math.PI / 2;
    const cx = GRAPH_CX + Math.cos(angle) * ringR;
    const cy = GRAPH_CY + Math.sin(angle) * ringR;
    nodes.forEach((node, nIdx) => {
      const subAngle = (nIdx / Math.max(1, nodes.length)) * Math.PI * 2;
      const subR = nIdx === 0 ? 0 : Math.min(180, 95 + Math.floor(nIdx / 5) * 65);
      node.x = Math.round(cx + Math.cos(subAngle) * subR);
      node.y = Math.round(cy + Math.sin(subAngle) * subR);
    });
  });

  saveAll();
  renderAll();
  centerViewportOnSphere();
  wakePhysics(0.8);
  showStatus(`Organized ${state.artifacts.length} file(s) into ${groups.size} folder(s) with ${plan.branches.length} new branch(es).`);
  if (navigator.onLine && state.token && state.syncRepo) {
    syncVaultWithGitHub('sync');
  }
}

async function runAutoOrganize() {
  if (state.artifacts.length < 2) {
    showStatus('Add at least 2 artifacts to auto-organize into folders & branches.');
    return;
  }
  els.autoOrgBtn.disabled = true;
  if (els.autoOrgLabel) els.autoOrgLabel.textContent = 'Analyzing...';
  showStatus('Analyzing artifacts to build folder & branch summary...', 0);
  try {
    let plan = null;
    try {
      plan = await buildAiOrgPlan();
    } catch { /* fallback to local organizer */ }
    if (!plan) plan = buildLocalOrgPlan();
    els.artStatusBar.classList.add('hidden');
    openOrgPreviewModal(plan);
  } finally {
    els.autoOrgBtn.disabled = false;
    if (els.autoOrgLabel) els.autoOrgLabel.textContent = 'Organize';
  }
}

els.autoOrgBtn?.addEventListener('click', runAutoOrganize);
els.closeOrgPreviewBtn?.addEventListener('click', closeOrgPreviewModal);
els.cancelOrgPreviewBtn?.addEventListener('click', closeOrgPreviewModal);
els.confirmOrgPreviewBtn?.addEventListener('click', applyOrgPlan);

// Attach mobile topbar contextual popover menu
const artMoreBtn = document.getElementById('artMoreBtn');
const artActionsMenu = document.getElementById('artActionsMenu');
const closeArtMenu = () => {
  artActionsMenu?.classList.remove('open');
  artMoreBtn?.classList.remove('active');
  artMoreBtn?.setAttribute('aria-expanded', 'false');
};
artMoreBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = artActionsMenu?.classList.toggle('open');
  artMoreBtn.classList.toggle('active', Boolean(isOpen));
  artMoreBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
});
artActionsMenu?.addEventListener('click', () => closeArtMenu());
document.addEventListener('click', (e) => {
  if (artActionsMenu?.classList.contains('open') && !artActionsMenu.contains(e.target) && e.target !== artMoreBtn) {
    closeArtMenu();
  }
});

// Attach gesture drag-to-dismiss & sliding segmented controls across Artifacts workspace
attachAdaptivePanelGesture({
  panel: els.nodeSidePanel,
  backdrop: els.sidePanelBackdrop,
  isOpen: () => Boolean(state.sidePanelId && !els.nodeSidePanel.classList.contains('hidden')),
  onClose: closeSidePanel
});
attachModalDragDismiss(els.fileViewerModal, closeFileViewer);
attachModalDragDismiss(els.inspectorModal, closeInspector);
attachModalDragDismiss(els.confirmModal, closeConfirm);
attachModalDragDismiss(els.offlineLoadModal, closeOfflineLoadModal);
attachModalDragDismiss(els.orgPreviewModal, closeOrgPreviewModal);
initSegmentedControl(document.querySelector('.view-switch'), '.mode-btn');
initSegmentedControl(document.querySelector('.explorer-tabs'), '.exp-tab');
initThemeSystem();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { });
}

enforceOwnerGate({
  onUnlock: () => {
    requestAnimationFrame(() => {
      if (state.artifacts.length) centerViewportOnSphere();
    });
  }
});
renderRepoSelect();
loadWorkspaceData(true);
if (state.token && navigator.onLine) {
  syncVaultWithGitHub('pull');
}
