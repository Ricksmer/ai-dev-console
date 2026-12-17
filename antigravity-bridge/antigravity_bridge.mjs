/**
 * GAEO <-> Real Google Antigravity Bridge (Node.js v2.0 — Zero Dependencies)
 *
 * Runs directly on any PC/Mac/VM with Node.js + the signed-in Antigravity CLI (`agy`).
 * Exposes the exact same API as `antigravity_bridge.py`:
 *   GET  /health
 *   GET  /v1/models   (real `agy models`, grouped with supported thinking efforts)
 *   GET  /v1/usage    (real `agy usage --json` — live 5h & weekly remaining %)
 *   POST /v1/chat     (real `agy -p --model --effort --mode --output-format json`)
 *
 * Usage:
 *   GAEO_BRIDGE_TOKEN=your-secret node antigravity_bridge.mjs
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const BRIDGE_TOKEN = String(process.env.GAEO_BRIDGE_TOKEN || '').trim();
const BRIDGE_PASSWORD = String(process.env.GAEO_BRIDGE_PASSWORD || '').trim();
const DEFAULT_AGY_MODEL = String(process.env.ANTIGRAVITY_MODEL || 'gemini-4-neon').trim() || 'gemini-4-neon';
const DEFAULT_AGY_EFFORT = String(process.env.ANTIGRAVITY_EFFORT || 'medium').trim().toLowerCase() || 'medium';
const AGY_AUTO_APPROVE = String(process.env.AGY_AUTO_APPROVE || '0').trim() === '1';
const AGY_DEFAULT_CWD = String(process.env.AGY_DEFAULT_CWD || '').trim();
const AGY_TIMEOUT_MS = Math.max(30000, Number(process.env.AGY_TIMEOUT_SECONDS || 300) * 1000);

const KNOWN_MODEL_SPECS = {
  'gemini-4-neon': {
    name: 'Gemini 4 Neon',
    group: 'Gemini Models',
    efforts: ['low', 'medium', 'high', 'xhigh'],
    default_effort: 'high'
  },
  'gemini-4-carbon': {
    name: 'Gemini 4 Carbon',
    group: 'Gemini Models',
    efforts: ['low', 'medium', 'high'],
    default_effort: 'medium'
  },
  'gemini-4-hydrogen': {
    name: 'Gemini 4 Hydrogen',
    group: 'Gemini Models',
    efforts: ['low', 'medium', 'high', 'xhigh'],
    default_effort: 'high'
  },
  'gemini-pro-orchestrator-neon': {
    name: 'Orchestrator (Neon)',
    group: 'Gemini Models',
    efforts: [],
    default_effort: ''
  },
  'gemini-pro-orchestrator': {
    name: 'Orchestrator (Carbon)',
    group: 'Gemini Models',
    efforts: [],
    default_effort: ''
  },
  'gemini-pro-orchestrator-argon': {
    name: 'Orchestrator (Argon)',
    group: 'Gemini Models',
    efforts: [],
    default_effort: ''
  },
  'claude-opus-5-5': {
    name: 'Claude Opus 5.5',
    group: 'Claude and GPT models',
    efforts: ['low', 'medium', 'high'],
    default_effort: 'medium'
  },
  'claude-sonnet-5-5': {
    name: 'Claude Sonnet 5.5',
    group: 'Claude and GPT models',
    efforts: ['low', 'medium', 'high'],
    default_effort: 'medium'
  }
};

const cache = {
  models: null,
  modelsAt: 0,
  usage: null,
  usageAt: 0,
  agyVersion: null
};

export function findAgyBinary() {
  const envBin = String(process.env.AGY_BIN || '').trim();
  if (envBin && fs.existsSync(envBin)) return envBin;

  const home = os.homedir();
  const candidates = [
    path.join(home, '.gemini', 'bin', 'agy.exe'),
    path.join(home, '.gemini', 'bin', 'agy'),
    path.join(home, '.local', 'bin', 'agy'),
    '/usr/local/bin/agy'
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch { /* ignore */ }
  }

  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = process.platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy'] : ['agy'];
  for (const dir of pathDirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
      } catch { /* ignore */ }
    }
  }
  return null;
}

function getAgyVersion(agyBin) {
  if (!agyBin) return '';
  if (cache.agyVersion !== null) return cache.agyVersion;
  try {
    const out = execFileSync(agyBin, ['--version'], { encoding: 'utf8', timeout: 8000 });
    cache.agyVersion = out.trim().split(/\r?\n/).pop()?.trim() || '';
    return cache.agyVersion;
  } catch {
    cache.agyVersion = '';
    return '';
  }
}

function normalizeEffort(raw, supported, defaultEffort = 'medium') {
  if (!supported || !supported.length) return '';
  let val = String(raw || '').trim().toLowerCase();
  if (['extra', 'extra-high', 'extra_high', 'extra high', 'max'].includes(val)) val = 'xhigh';
  if (supported.includes(val)) return val;
  if (val === 'xhigh' && supported.includes('high')) return 'high';
  if (supported.includes(defaultEffort)) return defaultEffort;
  return supported[0];
}

export function parseAgyModelsOutput(rawText) {
  const rawIds = [];
  const grouped = new Map();
  const effortOrder = { low: 0, medium: 1, high: 2, xhigh: 3 };

  for (const rawLine of String(rawText || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.toLowerCase().startsWith('fetching')) continue;
    const parts = line.split(/\t+|\s{2,}/);
    const modelId = (parts[0] || '').trim();
    const label = (parts[1] || modelId).trim();
    if (!/^[a-z0-9][a-z0-9._-]+$/i.test(modelId)) continue;
    rawIds.push(modelId);

    const m = modelId.match(/^(.+?)-(low|medium|high|xhigh)$/i);
    const baseId = (m ? m[1] : modelId).toLowerCase();
    const effort = m ? m[2].toLowerCase() : '';

    const spec = KNOWN_MODEL_SPECS[baseId] || {};
    const cleanName = spec.name || label.replace(/\s*\((Low|Medium|High|XHigh)\)\s*$/i, '').trim();
    const groupName = spec.group || (/claude|gpt/i.test(baseId) ? 'Claude and GPT models' : 'Gemini Models');

    if (!grouped.has(baseId)) {
      grouped.set(baseId, {
        id: baseId,
        name: cleanName,
        group: groupName,
        efforts: [],
        default_effort: spec.default_effort !== undefined ? spec.default_effort : (effort ? 'medium' : ''),
        variant_ids: {}
      });
    }
    const entry = grouped.get(baseId);
    if (effort && !entry.efforts.includes(effort)) entry.efforts.push(effort);
    if (effort) entry.variant_ids[effort] = modelId;
    else entry.variant_ids.default = modelId;
  }

  const models = [];
  for (const entry of grouped.values()) {
    entry.efforts.sort((a, b) => (effortOrder[a] ?? 99) - (effortOrder[b] ?? 99));
    if (entry.efforts.length && !entry.efforts.includes(entry.default_effort)) {
      entry.default_effort = entry.efforts.includes('medium') ? 'medium' : entry.efforts[0];
    }
    models.push(entry);
  }
  return { models, raw_ids: rawIds };
}

export function resolveAgyModelAndEffort(requestedModel, requestedEffort, availableRawIds = []) {
  let raw = String(requestedModel || '').trim();
  if (!raw || raw === 'antigravity-pro' || raw === 'antigravity/pro') {
    raw = DEFAULT_AGY_MODEL;
  }
  raw = raw.replace(/^(antigravity|google|anthropic|gemini)\//i, '').trim().toLowerCase();

  const m = raw.match(/^(.+?)-(low|medium|high|xhigh)$/);
  let baseId = m ? m[1] : raw;
  const embeddedEffort = m ? m[2] : '';

  if (baseId === 'gemini-4-argon' && availableRawIds.length && !availableRawIds.some((x) => x.startsWith('gemini-4-argon'))) {
    baseId = 'gemini-4-carbon';
  }

  const spec = KNOWN_MODEL_SPECS[baseId];
  const supported = spec ? spec.efforts : ['low', 'medium', 'high', 'xhigh'];
  const defEff = spec ? spec.default_effort : DEFAULT_AGY_EFFORT;
  const resolvedEffort = normalizeEffort(requestedEffort || embeddedEffort || defEff, supported, defEff);

  if (resolvedEffort) {
    const suffixed = `${baseId}-${resolvedEffort}`;
    if (!availableRawIds.length || availableRawIds.includes(suffixed)) {
      return { cliModel: suffixed, baseId, effort: resolvedEffort };
    }
  }
  if (availableRawIds.length && availableRawIds.includes(baseId)) {
    return { cliModel: baseId, baseId, effort: resolvedEffort };
  }
  return {
    cliModel: resolvedEffort ? `${baseId}-${resolvedEffort}` : baseId,
    baseId,
    effort: resolvedEffort
  };
}

function runAgyCommand(agyBin, args, { stdinText = null, cwd = undefined, timeoutMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(agyBin, args, {
      cwd: cwd || undefined,
      stdio: [stdinText !== null ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill(); } catch { /* ignore */ }
      reject(new Error(`Antigravity CLI timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code: code ?? 0, stdout, stderr });
    });

    if (stdinText !== null && child.stdin) {
      child.stdin.write(stdinText);
      child.stdin.end();
    }
  });
}

async function fetchAgyModels(agyBin, force = false) {
  if (!agyBin) {
    return {
      ok: true,
      source: 'fallback',
      models: Object.entries(KNOWN_MODEL_SPECS).map(([id, v]) => ({ id, ...v })),
      raw_ids: []
    };
  }
  const now = Date.now();
  if (!force && cache.models && (now - cache.modelsAt) < 300000) return cache.models;

  const { code, stdout, stderr } = await runAgyCommand(agyBin, ['models'], { timeoutMs: 25000 });
  if (code !== 0 && !stdout.trim()) {
    return { ok: false, source: 'agy-cli', error: (stderr || stdout).trim().slice(0, 400), models: [], raw_ids: [] };
  }
  const parsed = parseAgyModelsOutput(stdout);
  const res = {
    ok: true,
    source: 'agy-cli',
    agy_version: getAgyVersion(agyBin),
    fetched_at: now,
    ...parsed
  };
  cache.models = res;
  cache.modelsAt = now;
  return res;
}

export function parseAgyUsageJson(stdout) {
  const text = String(stdout || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('Invalid JSON from agy usage');
  const raw = JSON.parse(text.slice(start, end + 1));
  const cmdData = raw?.command?.data || {};
  const groups = (cmdData.groups || []).map((g) => ({
    name: g.name || '',
    description: g.description || '',
    buckets: (g.buckets || []).map((b) => {
      const frac = typeof b.remaining_fraction === 'number' ? b.remaining_fraction : null;
      const pct = frac !== null ? Math.round(Math.max(0, Math.min(1, frac)) * 100) : null;
      return {
        id: b.id || '',
        name: b.name || '',
        window: b.window || '',
        remaining_fraction: frac,
        remaining_pct: pct,
        reset_time: b.reset_time || '',
        description: b.description || ''
      };
    })
  }));
  return {
    ok: true,
    source: 'agy-cli',
    description: cmdData.description || '',
    groups,
    fetched_at: Date.now()
  };
}

async function fetchAgyUsage(agyBin, force = false) {
  if (!agyBin) {
    return {
      ok: false,
      source: 'unavailable',
      error: 'Antigravity CLI (agy) is not installed on this bridge host.',
      groups: []
    };
  }
  const now = Date.now();
  if (!force && cache.usage && (now - cache.usageAt) < 20000) return cache.usage;

  const { code, stdout, stderr } = await runAgyCommand(agyBin, ['usage', '--json'], { timeoutMs: 25000 });
  if (code !== 0 && !stdout.includes('{')) {
    return { ok: false, source: 'agy-cli', error: (stderr || stdout).trim().slice(0, 400), groups: [] };
  }
  try {
    const res = parseAgyUsageJson(stdout);
    res.agy_version = getAgyVersion(agyBin);
    cache.usage = res;
    cache.usageAt = now;
    return res;
  } catch (err) {
    return { ok: false, source: 'agy-cli', error: `Failed to parse agy usage: ${err.message}`, groups: [] };
  }
}

function resolveSafeCwd(requestedDir) {
  const candidate = String(requestedDir || AGY_DEFAULT_CWD || '').trim();
  if (!candidate) return null;
  const resolved = path.resolve(candidate);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return null;
  const rootsEnv = String(process.env.AGY_WORKSPACE_ROOTS || '').trim();
  if (rootsEnv) {
    const allowed = rootsEnv.split(path.delimiter).filter(Boolean).map((r) => path.resolve(r));
    const ok = allowed.some((root) => resolved === root || resolved.startsWith(root + path.sep));
    if (!ok) {
      const err = new Error('workspace_dir is outside AGY_WORKSPACE_ROOTS');
      err.status = 403;
      throw err;
    }
  }
  return resolved;
}

function safeSecretMatch(provided, expected) {
  if (!expected) return false;
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyAuth(req) {
  if (!BRIDGE_TOKEN && !BRIDGE_PASSWORD) {
    return { ok: false, status: 500, detail: 'Set GAEO_BRIDGE_PASSWORD (or GAEO_BRIDGE_TOKEN) on the bridge server.' };
  }
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) return { ok: false, status: 401, detail: 'Missing Bearer password or token.' };
  const provided = auth.slice(7).trim();
  if (!safeSecretMatch(provided, BRIDGE_TOKEN) && !safeSecretMatch(provided, BRIDGE_PASSWORD)) {
    return { ok: false, status: 403, detail: 'Invalid bridge password or token.' };
  }
  return { ok: true };
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type'
  });
  res.end(JSON.stringify(obj));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 4 * 1024 * 1024) {
        reject(new Error('Request payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (err) { reject(new Error('Invalid JSON payload')); }
    });
    req.on('error', reject);
  });
}

export function createBridgeServer() {
  const agyBin = findAgyBinary();

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type'
      });
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'gaeo-antigravity-bridge',
        version: '2.0.0',
        backend: agyBin ? 'agy-cli' : 'unconfigured',
        agy_available: Boolean(agyBin),
        agy_version: agyBin ? getAgyVersion(agyBin) : '',
        capabilities: {
          real_models: Boolean(agyBin),
          thinking_effort: true,
          live_usage: Boolean(agyBin),
          agent_tools: Boolean(agyBin)
        }
      });
    }

    const auth = verifyAuth(req);
    if (!auth.ok) return sendJson(res, auth.status, { ok: false, detail: auth.detail });

    if (req.method === 'GET' && pathname === '/v1/models') {
      const force = urlObj.searchParams.get('refresh') === '1' || urlObj.searchParams.get('refresh') === 'true';
      const data = await fetchAgyModels(agyBin, force);
      return sendJson(res, 200, data);
    }

    if (req.method === 'GET' && pathname === '/v1/usage') {
      const force = urlObj.searchParams.get('refresh') === '1' || urlObj.searchParams.get('refresh') === 'true';
      const data = await fetchAgyUsage(agyBin, force);
      return sendJson(res, 200, data);
    }

    if (req.method === 'POST' && pathname === '/v1/chat') {
      if (!agyBin) {
        return sendJson(res, 200, {
          ok: false,
          backend: 'agy-cli',
          error: 'Antigravity CLI (`agy`) was not found on this machine. Install Antigravity CLI and sign in with `agy login`.'
        });
      }
      let body;
      try { body = await readJsonBody(req); }
      catch (err) { return sendJson(res, 400, { ok: false, detail: err.message }); }

      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (!messages.length) return sendJson(res, 400, { ok: false, detail: 'Empty messages list.' });

      try {
        const modelsInfo = await fetchAgyModels(agyBin, false);
        const { cliModel, baseId, effort } = resolveAgyModelAndEffort(
          body.model,
          body.effort,
          modelsInfo.raw_ids || []
        );

        const mode = String(body.mode || 'ask').trim().toLowerCase();
        const convId = String(body.conversation_id || '').trim();
        const isResume = Boolean(convId);

        let promptText = '';
        if (isResume) {
          promptText = String(messages[messages.length - 1]?.content || '').trim();
        } else {
          const sections = [];
          if (body.system && String(body.system).trim()) {
            sections.push(`<system_context>\n${String(body.system).trim()}\n</system_context>`);
          }
          const lines = messages.slice(-12).map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content || ''}`);
          sections.push(lines.join('\n\n').trim());
          promptText = sections.filter(Boolean).join('\n\n').trim();
        }

        if (!promptText) return sendJson(res, 400, { ok: false, detail: 'Empty prompt.' });

        const args = ['--output-format', 'json', '--model', cliModel];
        if (effort) args.push('--effort', effort);
        if (mode === 'agent' && body.native_agent) {
          args.push('--mode', 'auto');
          if (AGY_AUTO_APPROVE) args.push('--dangerously-skip-permissions');
        } else {
          args.push('--mode', 'plan');
        }
        if (isResume) args.push('--conversation', convId);

        const cwd = resolveSafeCwd(body.workspace_dir);
        if (cwd) args.push('--add-dir', cwd);

        const useStdin = promptText.length > 5500;
        if (useStdin) {
          args.push('-p', 'Follow the full instructions and conversation provided on standard input.');
        } else {
          args.push('-p', promptText);
        }

        const { code, stdout, stderr } = await runAgyCommand(agyBin, args, {
          stdinText: useStdin ? promptText : null,
          cwd,
          timeoutMs: AGY_TIMEOUT_MS
        });

        // Invalidate usage cache so GAEO immediately fetches fresh quota
        cache.usage = null;
        cache.usageAt = 0;

        const outTrim = stdout.trim();
        const s = outTrim.indexOf('{');
        const e = outTrim.lastIndexOf('}');
        if (s !== -1 && e > s) {
          try {
            const parsed = JSON.parse(outTrim.slice(s, e + 1));
            const status = String(parsed.status || '').toUpperCase();
            const replyText = String(parsed.response || parsed.text || '').trim();
            if ((status === 'ERROR' || status === 'FAILED') && !replyText) {
              return sendJson(res, 200, { ok: false, backend: 'agy-cli', error: parsed.error || stderr.trim() || 'Antigravity CLI failed.' });
            }
            return sendJson(res, 200, {
              ok: true,
              backend: 'agy-cli',
              model: `antigravity/${baseId}`,
              cli_model: cliModel,
              effort,
              text: replyText || 'No response.',
              conversation_id: parsed.conversation_id || '',
              duration_seconds: parsed.duration_seconds || 0,
              num_turns: parsed.num_turns || 1,
              usage: parsed.usage || {}
            });
          } catch { /* fall through to plain text */ }
        }

        if (code !== 0) {
          return sendJson(res, 200, { ok: false, backend: 'agy-cli', error: (stderr || stdout).trim().slice(0, 500) || `agy exited with code ${code}` });
        }
        return sendJson(res, 200, {
          ok: true,
          backend: 'agy-cli',
          model: `antigravity/${baseId}`,
          cli_model: cliModel,
          effort,
          text: outTrim || 'No response.',
          conversation_id: '',
          usage: {}
        });
      } catch (err) {
        return sendJson(res, err.status || 200, { ok: false, backend: 'agy-cli', error: err.message });
      }
    }

    return sendJson(res, 404, { ok: false, detail: 'Not found' });
  });
}

// Run directly when executed as a CLI script
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  const agy = findAgyBinary();
  const server = createBridgeServer();
  server.listen(PORT, HOST, () => {
    console.log(`[GAEO Antigravity Bridge v2.0] Listening on http://${HOST}:${PORT}`);
    console.log(`[GAEO Antigravity Bridge v2.0] Antigravity CLI: ${agy ? `${agy} (v${getAgyVersion(agy)})` : 'NOT FOUND'}`);
    if (!BRIDGE_TOKEN && !BRIDGE_PASSWORD) {
      console.warn('[GAEO Antigravity Bridge v2.0] WARNING: Set GAEO_BRIDGE_PASSWORD or GAEO_BRIDGE_TOKEN — requests will be rejected.');
    }
  });
}
