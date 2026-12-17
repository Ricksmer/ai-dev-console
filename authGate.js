// Owner-Only Security Gate for GAEO (index.html & artifacts.html)
// 1. Verifies GitHub identity via GET https://api.github.com/user === OWNER_LOGIN ('Ricksmer')
// 2. Supports an optional salted PBKDF2-SHA256 local App Passcode + instant Lock button
// 3. Keeps the entire UI hidden until verified so unauthorized visitors see nothing

import { dismissBootVeil } from './uiMotion.js?v=68';

export const GAEO_GATEWAY_URL = 'https://gaeo-gateway.ricksmer-gaeo.workers.dev';
const OWNER_LOGIN = 'ricksmer';
const TOKEN_KEY = 'devconsole_gh_token';
const GW_SESSION_KEY = 'devconsole_gw_session';
const BRIDGE_TOKEN_KEY = 'devconsole_ag_bridge_token';
const BRIDGE_URL_KEY = 'devconsole_ag_bridge_url';
const PREVIEW_URLS_KEY = 'devconsole_preview_urls';
const VERIFIED_HASH_KEY = 'devconsole_owner_verified_hash';
const PASSCODE_META_KEY = 'devconsole_owner_passcode_v1';
const SESSION_UNLOCK_KEY = 'gaeo_session_unlocked_v1';
const PBKDF2_ITERS = 150000;

const ROBOT_LOGO_SVG = `
<svg width="46" height="46" viewBox="0 0 64 64" fill="none" aria-hidden="true">
  <path d="M 23 15 Q 32 10 41 15" stroke="#b8ff3b" stroke-width="2.6" stroke-linecap="round" opacity="0.72"/>
  <rect x="6" y="24" width="7" height="17" rx="3.5" fill="#0d1419" stroke="#b8ff3b" stroke-width="2.2"/>
  <rect x="51" y="24" width="7" height="17" rx="3.5" fill="#0d1419" stroke="#b8ff3b" stroke-width="2.2"/>
  <rect x="13" y="16" width="38" height="33" rx="11" fill="#0b1116" stroke="#b8ff3b" stroke-width="2.5"/>
  <rect x="17" y="20" width="30" height="25" rx="8" fill="#030507"/>
  <rect x="21" y="27.5" width="8.5" height="10" rx="3.8" fill="#b8ff3b"/>
  <rect x="34.5" y="27.5" width="8.5" height="10" rx="3.8" fill="#b8ff3b"/>
</svg>`;

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return arr;
}

async function sha256Hex(text) {
  const str = String(text || '');
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return toHex(buf);
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

async function derivePasscodeHash(passcode, saltBytes) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(passcode || '')),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERS, hash: 'SHA-256' },
    baseKey,
    256
  );
  return toHex(bits);
}

export function hasAppPasscode() {
  try {
    const raw = localStorage.getItem(PASSCODE_META_KEY);
    return !!(raw && JSON.parse(raw)?.hash);
  } catch {
    return false;
  }
}

export async function setAppPasscode(newPasscode) {
  const clean = String(newPasscode || '').trim();
  if (!clean) {
    localStorage.removeItem(PASSCODE_META_KEY);
    return false;
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasscodeHash(clean, salt);
  localStorage.setItem(PASSCODE_META_KEY, JSON.stringify({
    alg: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERS,
    salt: toHex(salt),
    hash
  }));
  sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
  return true;
}

export async function verifyAppPasscode(candidate) {
  try {
    const meta = JSON.parse(localStorage.getItem(PASSCODE_META_KEY) || 'null');
    if (!meta?.salt || !meta?.hash) return true;
    const hash = await derivePasscodeHash(String(candidate || '').trim(), fromHex(meta.salt));
    return hash === meta.hash;
  } catch {
    return false;
  }
}

export async function verifyOwnerGitHubToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return { ok: false, error: 'Enter your GitHub Personal Access Token.' };

  const tokenHash = await sha256Hex(`${OWNER_LOGIN}:${clean}`);
  if (!navigator.onLine) {
    if (localStorage.getItem(VERIFIED_HASH_KEY) === tokenHash) {
      return { ok: true, login: OWNER_LOGIN, offline: true };
    }
    return { ok: false, error: 'Connect to the internet once to verify @Ricksmer.' };
  }

  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${clean}`,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (!res.ok) {
      return { ok: false, error: res.status === 401 ? 'Invalid or expired GitHub token.' : `GitHub verification failed (${res.status}).` };
    }
    const user = await res.json();
    const login = String(user?.login || '').toLowerCase();
    if (login !== OWNER_LOGIN) {
      return { ok: false, error: `Access denied — locked exclusively to @${OWNER_LOGIN}.` };
    }
    localStorage.setItem(TOKEN_KEY, clean);
    localStorage.setItem(VERIFIED_HASH_KEY, tokenHash);
    return { ok: true, login: user.login };
  } catch {
    if (localStorage.getItem(VERIFIED_HASH_KEY) === tokenHash) {
      return { ok: true, login: OWNER_LOGIN, offline: true };
    }
    return { ok: false, error: 'Network error while verifying owner identity.' };
  }
}

export async function unlockViaGatewayPassword(password) {
  const clean = String(password || '').trim();
  if (!clean) return { ok: false, error: 'Enter your GAEO password.' };
  if (!navigator.onLine) {
    return { ok: false, error: 'Connect to the internet once to unlock GAEO.' };
  }
  try {
    const res = await fetch(`${GAEO_GATEWAY_URL}/v1/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: clean })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || (res.status === 403 ? 'Incorrect GAEO password.' : `Unlock failed (${res.status}).`) };
    }
    if (data.sessionToken) localStorage.setItem(GW_SESSION_KEY, data.sessionToken);
    if (data.ghToken) {
      localStorage.setItem(TOKEN_KEY, data.ghToken);
      const tokenHash = await sha256Hex(`${OWNER_LOGIN}:${data.ghToken}`);
      localStorage.setItem(VERIFIED_HASH_KEY, tokenHash);
    }
    if (data.bridgeToken) localStorage.setItem(BRIDGE_TOKEN_KEY, data.bridgeToken);
    if (data.bridgeUrl && /^https?:\/\//i.test(data.bridgeUrl)) {
      localStorage.setItem(BRIDGE_URL_KEY, String(data.bridgeUrl).trim().replace(/\/+$/, ''));
    }
    if (data.previewUrls && typeof data.previewUrls === 'object') {
      try {
        const existing = JSON.parse(localStorage.getItem(PREVIEW_URLS_KEY) || '{}');
        const merged = { ...existing, ...data.previewUrls };
        localStorage.setItem(PREVIEW_URLS_KEY, JSON.stringify(merged));
      } catch {
        localStorage.setItem(PREVIEW_URLS_KEY, JSON.stringify(data.previewUrls));
      }
    }
    return { ok: true, owner: data.owner || OWNER_LOGIN, hasCloudAi: !!data.hasCloudAi, data };
  } catch {
    return { ok: false, error: 'Could not reach GAEO private gateway. Check your connection.' };
  }
}

export function lockSessionNow() {
  sessionStorage.removeItem(SESSION_UNLOCK_KEY);
  document.body.classList.add('auth-locked');
  ensureGateOverlay();
  renderGateStep(hasAppPasscode() ? 'passcode' : 'password');
}

export function signOutAndWipeLocal() {
  sessionStorage.clear();
  localStorage.clear();
  if (typeof indexedDB !== 'undefined') {
    try { indexedDB.deleteDatabase('gaeo_artifact_files_v1'); } catch { /* noop */ }
  }
  window.location.reload();
}

let overlayEl = null;
let onUnlockCb = null;

function ensureGateOverlay() {
  if (overlayEl) {
    overlayEl.classList.remove('hidden');
    return overlayEl;
  }
  overlayEl = document.createElement('div');
  overlayEl.id = 'ownerAuthGate';
  overlayEl.className = 'owner-auth-gate';
  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');
  overlayEl.setAttribute('aria-label', 'GAEO Owner Verification');
  document.body.appendChild(overlayEl);
  return overlayEl;
}

function unlockUi() {
  sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
  document.body.classList.remove('auth-locked');
  if (overlayEl) {
    overlayEl.classList.add('is-leaving');
    setTimeout(() => {
      overlayEl.classList.add('hidden');
      overlayEl.classList.remove('is-leaving');
    }, 240);
  }
  dismissBootVeil({ revealApp: true });
  if (typeof onUnlockCb === 'function') {
    try { onUnlockCb(); } catch { /* noop */ }
  }
}

function renderGateStep(mode, message = '') {
  const gate = ensureGateOverlay();
  gate.classList.remove('is-leaving');
  dismissBootVeil({ revealApp: false });
  if (mode === 'checking') {
    gate.innerHTML = `
      <div class="auth-card">
        <div class="auth-logo">${ROBOT_LOGO_SVG}</div>
        <h1 class="auth-title">GAEO</h1>
        <p class="auth-sub">Verifying @Ricksmer...</p>
      </div>
    `;
    return;
  }

  if (mode === 'passcode') {
    gate.innerHTML = `
      <form id="authPassForm" class="auth-card">
        <div class="auth-logo">${ROBOT_LOGO_SVG}</div>
        <h1 class="auth-title">GAEO Locked</h1>
        <p class="auth-sub">Private console for <strong>@Ricksmer</strong></p>
        <input id="authPassInput" type="password" autocomplete="current-password" class="auth-input" placeholder="Enter your passcode" required />
        <div id="authErr" class="auth-err">${message}</div>
        <button type="submit" class="auth-btn">Unlock</button>
        <button id="authSwitchTokenBtn" type="button" class="auth-link-btn">Verify with GitHub Token instead</button>
      </form>
    `;
    const form = gate.querySelector('#authPassForm');
    const inp = gate.querySelector('#authPassInput');
    const errEl = gate.querySelector('#authErr');
    inp?.focus();
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.textContent = '';
      const ok = await verifyAppPasscode(inp.value);
      if (ok) {
        unlockUi();
      } else {
        errEl.textContent = 'Incorrect passcode.';
        inp.value = '';
        inp.focus();
      }
    });
    gate.querySelector('#authSwitchTokenBtn')?.addEventListener('click', () => renderGateStep('token'));
    return;
  }

  if (mode === 'password') {
    gate.innerHTML = `
      <form id="authGatewayForm" class="auth-card">
        <div class="auth-logo">${ROBOT_LOGO_SVG}</div>
        <h1 class="auth-title">GAEO Private Access</h1>
        <p class="auth-sub">Enter your private password to unlock <strong>@Ricksmer</strong> &amp; all connected AI models.</p>
        <input id="authGatewayInput" type="password" autocomplete="current-password" class="auth-input" placeholder="GAEO password" required />
        <div id="authErr" class="auth-err">${message}</div>
        <button id="authSubmitBtn" type="submit" class="auth-btn">Unlock GAEO</button>
        <button id="authSwitchTokenBtn" type="button" class="auth-link-btn">Use GitHub Token instead</button>
      </form>
    `;
    const form = gate.querySelector('#authGatewayForm');
    const inp = gate.querySelector('#authGatewayInput');
    const errEl = gate.querySelector('#authErr');
    const btn = gate.querySelector('#authSubmitBtn');
    inp?.focus();

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Unlocking...';
      const res = await unlockViaGatewayPassword(inp.value);
      if (res.ok) {
        unlockUi();
        window.location.reload();
      } else {
        errEl.textContent = res.error;
        btn.disabled = false;
        btn.textContent = 'Unlock GAEO';
        inp.value = '';
        inp.focus();
      }
    });
    gate.querySelector('#authSwitchTokenBtn')?.addEventListener('click', () => renderGateStep('token'));
    return;
  }

  // Fallback: Manual GitHub Owner Token verification
  gate.innerHTML = `
    <form id="authTokenForm" class="auth-card">
      <div class="auth-logo">${ROBOT_LOGO_SVG}</div>
      <h1 class="auth-title">GAEO Private Access</h1>
      <p class="auth-sub">Restricted exclusively to <strong>@Ricksmer</strong>. Sign in with your GitHub token or private password.</p>
      <input id="authTokenInput" type="password" autocomplete="off" class="auth-input" placeholder="ghp_... or github_pat_..." required />
      <div id="authErr" class="auth-err">${message}</div>
      <button id="authSubmitBtn" type="submit" class="auth-btn">Verify Owner</button>
      <button id="authSwitchPassBtn" type="button" class="auth-link-btn">Unlock with GAEO Password instead</button>
    </form>
  `;
  const form = gate.querySelector('#authTokenForm');
  const inp = gate.querySelector('#authTokenInput');
  const errEl = gate.querySelector('#authErr');
  const btn = gate.querySelector('#authSubmitBtn');
  inp?.focus();

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Verifying...';
    const res = await verifyOwnerGitHubToken(inp.value);
    if (res.ok) {
      unlockUi();
      window.location.reload();
    } else {
      errEl.textContent = res.error;
      btn.disabled = false;
      btn.textContent = 'Verify Owner';
      inp.focus();
    }
  });
  gate.querySelector('#authSwitchPassBtn')?.addEventListener('click', () => renderGateStep('password'));
}

export async function enforceOwnerGate(options = {}) {
  if (typeof options?.onUnlock === 'function') onUnlockCb = options.onUnlock;
  const existingToken = (localStorage.getItem(TOKEN_KEY) || '').trim();
  const passcodeEnabled = hasAppPasscode();
  const sessionUnlocked = sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';

  if (!existingToken) {
    document.body.classList.add('auth-locked');
    renderGateStep('password');
    return false;
  }

  // If verified token already exists in this tab session and passcode isn't waiting, fast-check
  const cachedHash = localStorage.getItem(VERIFIED_HASH_KEY);
  const currentHash = await sha256Hex(`${OWNER_LOGIN}:${existingToken}`);
  const matchesCached = cachedHash === currentHash;

  if (passcodeEnabled && !sessionUnlocked) {
    document.body.classList.add('auth-locked');
    renderGateStep('passcode');
    // Verify GitHub token in background too so revoked/non-owner tokens can never bypass
    verifyOwnerGitHubToken(existingToken).then((res) => {
      if (!res.ok) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(VERIFIED_HASH_KEY);
        document.body.classList.add('auth-locked');
        renderGateStep('password', res.error);
      }
    });
    return false;
  }

  if (matchesCached) {
    unlockUi();
    // Background online re-verification to revoke access immediately if token becomes invalid
    if (navigator.onLine) {
      verifyOwnerGitHubToken(existingToken).then((res) => {
        if (!res.ok) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(VERIFIED_HASH_KEY);
          sessionStorage.removeItem(SESSION_UNLOCK_KEY);
          document.body.classList.add('auth-locked');
          renderGateStep('password', res.error);
        }
      });
    }
    return true;
  }

  // First time verifying an already-stored token against GitHub @Ricksmer
  document.body.classList.add('auth-locked');
  renderGateStep('checking');
  const res = await verifyOwnerGitHubToken(existingToken);
  if (res.ok) {
    if (passcodeEnabled && !sessionUnlocked) {
      renderGateStep('passcode');
      return false;
    }
    unlockUi();
    return true;
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(VERIFIED_HASH_KEY);
    renderGateStep('password', res.error);
    return false;
  }
}
