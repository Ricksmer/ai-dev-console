import { encryptVaultPayload, decryptVaultPayload } from './vaultCrypto.js?v=68';
import { isAllowedArtifactFile, buildArtifactFromFile } from './mediaHelper.js?v=68';
import { saveFileBlob } from './fileStore.js?v=68';
import { initGaeoBuddy } from './gaeoBuddy.js?v=68';
import {
  extractToolCalls,
  stripToolProtocol,
  buildToolsSystemPrompt,
  describeToolActivity,
  executeGaeoTool,
  tryDetectDirectWorkspaceIntent
} from './gaeoTools.js?v=68';
import {
  GAEO_GATEWAY_URL,
  unlockViaGatewayPassword,
  enforceOwnerGate,
  verifyOwnerGitHubToken,
  hasAppPasscode,
  setAppPasscode,
  lockSessionNow
} from './authGate.js?v=68';
import {
  openAnimatedModal,
  closeAnimatedModal,
  attachModalDragDismiss,
  attachLeftDrawerGesture,
  attachToastSwipeDismiss,
  initSegmentedControl,
  syncAnimatedCollapse,
  initThemeSystem
} from './uiMotion.js?v=68';

const STORAGE_KEYS = {
  token: 'devconsole_gh_token',
  gwSession: 'devconsole_gw_session',
  repos: 'devconsole_repos',
  activeRepo: 'devconsole_active_repo',
  activeContact: 'devconsole_active_contact',
  previewUrls: 'devconsole_preview_urls',
  syncRepo: 'devconsole_sync_repo',
  vaultPass: 'devconsole_vault_pass',
  model: 'devconsole_model',
  mode: 'devconsole_mode',
  fastProvider: 'devconsole_fast_provider',
  fastKey: 'devconsole_fast_key',
  thinkingEffort: 'devconsole_thinking_effort',
  agBridgeUrl: 'devconsole_ag_bridge_url',
  agBridgeToken: 'devconsole_ag_bridge_token',
  liveUsage: 'devconsole_live_usage_v1',
  agyConvPrefix: 'devconsole_agy_conv_',
  artifactsPrefix: 'devconsole_artifacts_',
  fastChatPrefix: 'devconsole_fastchat_',
  draftPrefix: 'devconsole_draft_',
  cachePrefix: 'devconsole_cache_',
  outbox: 'devconsole_outbox'
};

const DEFAULT_REPOS = [
  'Ricksmer/Klaro-Cabatingan-Ricksmer-G1',
  'Ricksmer/gitutor-agent',
  'Ricksmer/ai-dev-console'
];
const DEFAULT_PREVIEW_URLS = {
  'Ricksmer/Klaro-Cabatingan-Ricksmer-G1': 'https://klaro-u2ud.onrender.com/',
  'Ricksmer/gitutor-agent': 'https://gitutor.onrender.com',
  'Ricksmer/ai-dev-console': 'https://ricksmer.github.io/ai-dev-console/'
};
const DEFAULT_SYNC_REPO = 'Ricksmer/gitutor-agent';
const SELF_DEV_REPO = 'Ricksmer/ai-dev-console';

function isSelfDevRepo(repo) {
  return String(repo || '').toLowerCase() === SELF_DEV_REPO.toLowerCase();
}

function isSelfDevMode() {
  return String(state.activeContact || '').toLowerCase() === `manager:${SELF_DEV_REPO}`.toLowerCase();
}

const MODEL_LABELS = {
  'cf/gemma-4-26b': 'Gemma 4 26B (Cloud)',
  'cf/qwen-3.8-27b': 'Qwen 3.8 27B (Cloud)',
  'cf/gpt-oss-120b': 'GPT-OSS 120B (Cloud)',
  'cf/qwen-2.5-coder-32b': 'Qwen 2.5 Coder 32B',
  'cf/llama-3.3-70b': 'Llama 3.3 70B Fast',
  'cf/llama-4-scout': 'Llama 4 Scout 17B',
  'agy/gemini-4-neon': 'Gemini 4 Neon (AGY)',
  'agy/gemini-4-carbon': 'Gemini 4 Carbon (AGY)',
  'agy/gemini-4-hydrogen': 'Gemini 4 Hydrogen (AGY)',
  'agy/gemini-pro-orchestrator-neon': 'Orchestrator · Neon',
  'agy/gemini-pro-orchestrator': 'Orchestrator · Carbon',
  'agy/gemini-pro-orchestrator-argon': 'Orchestrator · Argon',
  'agy/claude-opus-5-5': 'Claude Opus 5.5 (AGY)',
  'agy/claude-sonnet-5-5': 'Claude Sonnet 5.5 (AGY)',
  'antigravity/gemini-4-neon': 'Gemini 4 Neon',
  'antigravity/gemini-4-carbon': 'Gemini 4 Carbon',
  'antigravity/gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'antigravity/gemini-pro-orchestrator-neon': 'Orchestrator · Neon',
  'antigravity/gemini-pro-orchestrator': 'Orchestrator · Carbon',
  'antigravity/gemini-pro-orchestrator-argon': 'Orchestrator · Argon',
  'antigravity/claude-opus-5-5': 'Claude Opus 5.5',
  'antigravity/claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'google/gemini-4-neon': 'Gemini 4 Neon',
  'google/gemini-4-carbon': 'Gemini 4 Carbon',
  'google/gemini-4-argon': 'Gemini 4 Argon',
  'google/gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'anthropic/claude-sonnet-4-6': 'Claude Sonnet 4.6',
  'anthropic/claude-opus-4-6': 'Claude Opus 4.6',
  'openai/gpt-5.3-codex': 'GPT-5.3 Codex',
  'opencode/nemotron-3.5-super-vl-free': 'Nemotron 3.5 Super',
  'opencode/flint-40b-free': 'Flint 40B',
  'opencode/mimo-v2.6-flash-free': 'MiMo V2.6 Flash',
  'opencode/hy4-flash-free': 'HY4 Flash',
  'opencode/nemotron-3.5-lightning-free': 'Nemotron Lightning',
  'opencode/beam-free': 'Beam',
  'opencode/big-pickle': 'Big Pickle',
  'opencode/deepseek-v4.1-flash-free': 'DeepSeek V4.1',
  'groq/llama-3.3-70b-versatile': 'Llama 3.3 70B',
  'groq/qwen/qwen3-32b': 'Qwen 3 32B',
  'groq/meta-llama/llama-4-scout-17b-16e-instruct': 'Llama 4 Scout Vision',
  'gemini/gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini/gemini-4-carbon': 'Gemini 4 Carbon',
  'gemini/gemini-4-argon': 'Gemini 4 Argon',
  'gemini/gemini-4-neon': 'Gemini 4 Neon',
  'gemini/gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'gemini/gemini-3.1-flash-lite': 'Gemini 3.1 Flash-Lite',
  'antigravity/pro': 'Gemini 4 Neon (AGY)',
  'antigravity-pro': 'Gemini 4 Neon (AGY)',
  'offline/local-search': 'Offline Local Assistant',
  'ollama/gemma4:12b': 'Gemma 4 12B (Local)',
  'ollama/qwen2.5-coder:7b': 'Qwen 2.5 Coder 7B (Local)',
  'ollama/gemma4:26b': 'Gemma 4 26B (Local)'
};

const NATIVE_EFFORT_CAPS = {
  'gemini-4-neon': ['low', 'medium', 'high', 'xhigh'],
  'gemini-4-hydrogen': ['low', 'medium', 'high', 'xhigh'],
  'gemini-4-carbon': ['low', 'medium', 'high'],
  'gemini-4-argon': ['low', 'medium', 'high'],
  'gemini-3.8-flash': ['low', 'medium', 'high'],
  'gemini-3.5-flash-lite': ['low', 'medium', 'high'],
  'claude-opus-5-5': ['low', 'medium', 'high'],
  'claude-sonnet-5-5': ['low', 'medium', 'high']
};

function stripModelPrefix(modelId) {
  return String(modelId || '')
    .trim()
    .replace(/^(agy|antigravity|google|anthropic|gemini|cf|openai)\//i, '')
    .replace(/-(low|medium|high|xhigh)$/i, '')
    .toLowerCase();
}

function getSupportedEffortsForModel() {
  // All 4 thinking effort levels are universally available on every model and mode.
  return ['low', 'medium', 'high', 'xhigh'];
}

function resolveEffortForModel(modelId, desired = state.thinkingEffort) {
  let val = String(desired || 'medium').trim().toLowerCase();
  if (['extra', 'extra-high', 'extra_high', 'max'].includes(val)) val = 'xhigh';
  return ['low', 'medium', 'high', 'xhigh'].includes(val) ? val : 'medium';
}

function resolveNativeBridgeEffort(modelId, desired = state.thinkingEffort) {
  const val = resolveEffortForModel(modelId, desired);
  const base = stripModelPrefix(modelId);
  if (base.includes('orchestrator')) return '';
  const nativeCap = NATIVE_EFFORT_CAPS[base];
  if (!nativeCap) return val === 'xhigh' ? 'high' : val;
  if (nativeCap.includes(val)) return val;
  return val === 'xhigh' && nativeCap.includes('high') ? 'high' : nativeCap[nativeCap.length - 1];
}

function effortDirectiveFor(effort) {
  const e = resolveEffortForModel('', effort);
  if (e === 'low') return 'Thinking effort: LOW. Keep your answer crisp, direct, and minimal.';
  if (e === 'high') return 'Thinking effort: HIGH. Analyze edge cases, architecture, and verification steps carefully before responding.';
  if (e === 'xhigh') return 'Thinking effort: EXTRA HIGH. Perform exhaustive step-by-step reasoning, verify all failure modes and dependencies, and deliver a thorough solution.';
  return 'Thinking effort: MEDIUM. Balance clarity, precision, and depth.';
}

function effortTemperatureFor(effort, isPlan = false) {
  const e = resolveEffortForModel('', effort);
  if (e === 'xhigh') return 0.15;
  if (e === 'high') return 0.2;
  if (e === 'low') return isPlan ? 0.25 : 0.35;
  return isPlan ? 0.25 : 0.3;
}

function effortShortLabel(effort) {
  const e = String(effort || '').toLowerCase();
  if (e === 'low') return 'Low';
  if (e === 'medium') return 'Med';
  if (e === 'high') return 'High';
  if (e === 'xhigh') return 'XHigh';
  return 'Med';
}

function effortFullLabel(effort) {
  const e = String(effort || '').toLowerCase();
  if (e === 'low') return 'Low';
  if (e === 'medium') return 'Medium';
  if (e === 'high') return 'High';
  if (e === 'xhigh') return 'Extra High';
  return 'Medium';
}

function normalizeAntigravityModelId(id) {
  if (id === 'antigravity-pro' || id === 'antigravity/pro') return 'agy/gemini-4-neon';
  if (id === 'cf/deepseek-v4.1' || id === 'cf/deepseek-r1-32b') return 'cf/qwen-3.8-27b';
  if (id === 'cf/gemma-3-12b') return 'cf/gemma-4-26b';
  return id;
}

const MODEL_GUIDE_CATALOG = [
  {
    id: 'cloud-ai',
    title: 'GAEO Cloud AI',
    sub: 'Cloudflare Edge · Always on, password unlocked, zero keys',
    badge: '24/7 Edge',
    accent: 'sec-cloud',
    subgroups: [
      {
        id: 'cf-general',
        title: 'General & Fast Models',
        items: [
          { id: 'cf/gemma-4-26b', kind: 'universal', name: 'Gemma 4 26B', tier: 'Cloud · Always On', tierCls: 'tier-unlimited', desc: 'Google Gemma 4 26B running 24/7 through your private GAEO gateway. Great all-around speed and quality in Ask, Plan, and Agent.' },
          { id: 'cf/llama-3.3-70b', kind: 'universal', name: 'Llama 3.3 70B Fast', tier: 'Cloud · Ultra Fast', tierCls: 'tier-unlimited', desc: 'FP8-accelerated 70B model on Cloudflare edge for rapid Q&A, code reviews, and autonomous workspace tasks.' },
          { id: 'cf/llama-4-scout', kind: 'universal', name: 'Llama 4 Scout 17B', tier: 'Cloud · Versatile', tierCls: 'tier-unlimited', desc: 'Meta Llama 4 Scout MoE model for crisp planning, summaries, and repo workflows.' }
        ]
      },
      {
        id: 'cf-reasoning',
        title: 'Reasoning & Coding Models',
        items: [
          { id: 'cf/qwen-3.8-27b', kind: 'universal', name: 'Qwen 3.8 27B', tier: 'Cloud · Fast Reasoning', tierCls: 'tier-unlimited', desc: 'Sub-second Qwen 3.8 27B reasoning & coding engine on your private Cloudflare gateway with full Low–XHigh thinking depth.' },
          { id: 'cf/qwen-2.5-coder-32b', kind: 'universal', name: 'Qwen 2.5 Coder 32B', tier: 'Cloud · Coder', tierCls: 'tier-unlimited', desc: '32B code-specialized model tuned for multi-file edits, PR diffs, and clean refactoring.' },
          { id: 'cf/gpt-oss-120b', kind: 'universal', name: 'GPT-OSS 120B', tier: 'Cloud · 120B Power', tierCls: 'tier-power', desc: 'Heavyweight 120B reasoning model with native reasoning effort control for complex architecture, debugging, and autonomous tool use.' }
        ]
      }
    ]
  },
  {
    id: 'github-ci',
    title: 'GitHub Actions CI',
    sub: 'Ephemeral Linux runners · Full repo builds & automated PRs',
    badge: '24/7 Runners',
    accent: 'sec-ci',
    subgroups: [
      {
        id: 'ci-included',
        title: 'Included CI Runners',
        items: [
          { id: 'opencode/nemotron-3.5-super-vl-free', kind: 'universal', name: 'Nemotron 3.5 Super (CI)', tier: '24/7 Cloud CI', tierCls: 'tier-unlimited', desc: 'Runs inside GitHub Actions Linux containers for full repo checkout, build tests, and automated Pull Requests with zero PC needed.' },
          { id: 'opencode/flint-40b-free', kind: 'universal', name: 'Flint 40B (CI)', tier: '24/7 Cloud CI', tierCls: 'tier-unlimited', desc: 'Dense 40B engineering model for heavy backend logic and multi-file refactors in CI.' },
          { id: 'opencode/mimo-v2.6-flash-free', kind: 'universal', name: 'MiMo V2.6 Flash (CI)', tier: '24/7 Cloud CI', tierCls: 'tier-unlimited', desc: 'Fast, sharp cloud coder ideal for rapid iterations, bug fixes, and automated tests.' }
        ]
      },
      {
        id: 'ci-secrets',
        title: 'Repo Secret Models',
        items: [
          { id: 'google/gemini-4-neon', kind: 'universal', name: 'Gemini 4 Neon (CI)', tier: 'Repo Secret', tierCls: 'tier-power', desc: 'Runs Gemini 4 Neon inside GitHub Actions using GEMINI_API_KEY in repo secrets.' },
          { id: 'anthropic/claude-sonnet-4-6', kind: 'universal', name: 'Claude Sonnet 4.6 (CI)', tier: 'Repo Secret', tierCls: 'tier-power', desc: 'Runs Claude Sonnet inside GitHub Actions using ANTHROPIC_API_KEY secret.' }
        ]
      }
    ]
  },
  {
    id: 'direct-api',
    title: 'Direct Cloud APIs',
    sub: 'Google & Groq servers · Optional BYOK API key',
    badge: 'API Key',
    accent: 'sec-api',
    subgroups: [
      {
        id: 'api-gemini',
        title: 'Google Gemini API',
        providerKey: 'gemini',
        items: [
          { id: 'gemini-4-neon', kind: 'universal', name: 'Gemini 4 Neon (API)', tier: 'Cloud API Key', tierCls: 'tier-power', desc: 'Direct Gemini API call using your AIza key with thinkingLevel control — runs 24/7 from the cloud.' },
          { id: 'gemini-4-carbon', kind: 'universal', name: 'Gemini 4 Carbon (API)', tier: 'Cloud API Key', tierCls: 'tier-power', desc: 'Direct Gemini API balanced model with configurable thinking effort.' },
          { id: 'gemini-4-hydrogen', kind: 'universal', name: 'Gemini 4 Hydrogen (API)', tier: 'Cloud API Key', tierCls: 'tier-power', desc: 'Fast Gemini 4 daily driver via direct API key (1M context + vision).' },
          { id: 'gemini-3.5-flash-lite', kind: 'universal', name: 'Gemini 3.5 Flash-Lite', tier: 'Cloud API · Fast', tierCls: 'tier-unlimited', desc: 'Fastest 1M-context Gemini model for instant replies with minimal quota burn.' }
        ]
      },
      {
        id: 'api-groq',
        title: 'Groq LPU API',
        providerKey: 'groq',
        items: [
          { id: 'groq', kind: 'universal', name: 'Groq · Llama 3.3 70B', tier: 'Cloud API · Fast', tierCls: 'tier-unlimited', desc: 'Sub-second 70B open model on Groq LPUs.' },
          { id: 'groq-qwen', kind: 'universal', name: 'Groq · Qwen 3 32B', tier: 'Cloud API · Coder', tierCls: 'tier-unlimited', desc: 'Alibaba Qwen 3 32B running on Groq for crisp coding and structured plans.' },
          { id: 'groq-gemma', kind: 'universal', name: 'Groq · Llama 4 Scout', tier: 'Cloud API · Vision', tierCls: 'tier-unlimited', desc: 'Fast multimodal vision model on Groq for analyzing screenshots and images.' }
        ]
      }
    ]
  },
  {
    id: 'vm-bridge',
    title: 'Cloud VM Bridge',
    sub: 'Antigravity CLI · 24/7 Google Cloud VM with live plan quota',
    badge: 'Cloud VM',
    accent: 'sec-vm',
    subgroups: [
      {
        id: 'vm-gemini',
        title: 'Gemini Models',
        liveGroupMatch: 'gemini',
        items: [
          { id: 'agy/gemini-4-neon', kind: 'universal', name: 'Gemini 4 Neon (VM)', tier: 'Cloud VM · Low–XHigh', tierCls: 'tier-power', desc: 'Flagship Gemini 4 Neon via your 24/7 Antigravity Cloud VM with full thinking controls.' },
          { id: 'agy/gemini-4-carbon', kind: 'universal', name: 'Gemini 4 Carbon (VM)', tier: 'Cloud VM · Balanced', tierCls: 'tier-power', desc: 'Balanced Gemini 4 Carbon reasoning via your 24/7 Antigravity Cloud VM.' },
          { id: 'agy/gemini-4-hydrogen', kind: 'universal', name: 'Gemini 4 Hydrogen (VM)', tier: 'Cloud VM · Low–XHigh', tierCls: 'tier-power', desc: 'Fast Gemini 4 Hydrogen daily driver via your 24/7 Antigravity Cloud VM.' },
          { id: 'agy/gemini-pro-orchestrator-neon', kind: 'universal', name: 'Orchestrator (Neon)', tier: 'Cloud VM · Multi-Step', tierCls: 'tier-power', desc: 'Native Orchestrator powered by Neon via your 24/7 Antigravity Cloud VM.' }
        ]
      },
      {
        id: 'vm-claude',
        title: 'Claude and GPT Models',
        liveGroupMatch: 'claude',
        items: [
          { id: 'agy/claude-opus-5-5', kind: 'universal', name: 'Claude Opus 5.5 (VM)', tier: 'Cloud VM · Claude', tierCls: 'tier-power', desc: 'Uses your Antigravity Claude/GPT quota bucket via your 24/7 Cloud VM.' },
          { id: 'agy/claude-sonnet-5-5', kind: 'universal', name: 'Claude Sonnet 5.5 (VM)', tier: 'Cloud VM · Claude', tierCls: 'tier-power', desc: 'Fast Claude Sonnet coding model via your 24/7 Cloud VM.' }
        ]
      }
    ]
  }
];

const GROQ_PROVIDER_MODELS = {
  'groq': 'llama-3.3-70b-versatile',
  'groq-qwen': 'qwen/qwen3-32b',
  'groq-gemma': 'meta-llama/llama-4-scout-17b-16e-instruct'
};

function isMobileDevice() {
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820;
}

const OLLAMA_PROVIDER_MODELS = {
  'ollama-gemma12': 'gemma4:12b',
  'ollama-qwen7': 'qwen2.5-coder:7b',
  'ollama-gemma26': 'gemma4:26b'
};

const GEMINI_PROVIDER_MODELS = {
  'gemini': 'gemini-4-hydrogen',
  'gemini-4-hydrogen': 'gemini-4-hydrogen',
  'gemini-4-carbon': 'gemini-4-carbon',
  'gemini-4-argon': 'gemini-4-carbon',
  'gemini-4-neon': 'gemini-4-neon',
  'gemini-3.5-flash-lite': 'gemini-3.5-flash-lite'
};

function isCloudGatewayModel(modelId = state.model) {
  return String(modelId || '').trim().startsWith('cf/');
}

function isCiRunnerModel(modelId = state.model) {
  return /^(opencode\/|google\/|anthropic\/|openai\/)/i.test(String(modelId || '').trim());
}

function isLocalOllamaProvider(provider = state.model) {
  return Boolean(OLLAMA_PROVIDER_MODELS[provider]);
}

function isGeminiProvider(provider = state.model) {
  return Boolean(GEMINI_PROVIDER_MODELS[provider]);
}

function isGroqProvider(provider = state.model) {
  return Boolean(GROQ_PROVIDER_MODELS[provider]);
}

function isAntigravityBridgeProvider(provider = state.model) {
  const p = String(provider || '').trim();
  return p === 'antigravity-pro' || p === 'antigravity/pro' || p.startsWith('agy/') || p.startsWith('antigravity/');
}

const STRICT_HONESTY_RULE = 'STRICT HONESTY RULE: Never claim, imply, or exaggerate that a repository, file, branch, commit, or PR action succeeded unless you directly received "ok": true from a tool execution in this session or see direct proof in the provided context. If a tool fails (for example, missing GitHub token scope), report the real error honestly.';

const GAEO_PERSONA = `You are GAEO, Ricksmer's autonomous personal AI chief of staff with live access across every repository on his GitHub account and every floor in his workspace. You coordinate his project managers, add or create remote repositories, inspect and edit remote files, create branches, open and merge Pull Requests, manage issues, and speak concisely in plain English. ${STRICT_HONESTY_RULE}`;

function projectDisplayName(repo) {
  const leaf = (repo || '').split('/')[1] || repo || 'Project';
  if (/klaro/i.test(leaf)) return 'Klaro';
  if (/gitutor/i.test(leaf)) return 'GITutor';
  if (/ai-dev-console/i.test(leaf)) return 'GAEO App';
  return leaf.replace(/[-_]+/g, ' ');
}

function managerPersonaFor(repo) {
  const proj = projectDisplayName(repo);
  return `You are the ${proj} Manager — the dedicated floor boss for the ${proj} project (${repo}), reporting to Ricksmer and GAEO. You own this project's architecture, backlog, code quality, remote files, and Pull Requests. Stay focused on ${proj} and speak concisely in plain English. ${STRICT_HONESTY_RULE}`;
}

const ICONS = {
  gaeo: '<svg width="17" height="17" viewBox="0 0 64 64" fill="none"><path d="M 23 15 Q 32 10 41 15" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" opacity="0.7"/><rect x="6" y="24" width="7" height="17" rx="3.5" fill="#0d1419" stroke="currentColor" stroke-width="2.4"/><rect x="51" y="24" width="7" height="17" rx="3.5" fill="#0d1419" stroke="currentColor" stroke-width="2.4"/><rect x="13" y="16" width="38" height="33" rx="11" fill="#0b1116" stroke="currentColor" stroke-width="2.8"/><rect x="17" y="20" width="30" height="25" rx="8" fill="#030507"/><rect x="21" y="27.5" width="8.5" height="10" rx="3.8" fill="currentColor"/><rect x="34.5" y="27.5" width="8.5" height="10" rx="3.8" fill="currentColor"/></svg>',
  manager: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
  copy: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
  pr: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"></circle><circle cx="6" cy="6" r="3"></circle><path d="M13 6h3a2 2 0 0 1 2 2v7"></path><line x1="6" y1="9" x2="6" y2="21"></line></svg>',
  external: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"></line><polyline points="7 7 17 7 17 17"></polyline></svg>',
  edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>',
  up: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>',
  down: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>',
  zap: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
  close: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
  selfDev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>'
};

function normalizeMode(raw) {
  if (raw === 'fast' || raw === 'ask') return 'ask';
  if (raw === 'plan') return 'plan';
  return 'agent';
}

const initialSavedModel = normalizeAntigravityModelId(
  localStorage.getItem(STORAGE_KEYS.model) || localStorage.getItem(STORAGE_KEYS.fastProvider) || 'cf/gemma-4-26b'
);

const state = {
  token: localStorage.getItem(STORAGE_KEYS.token) || '',
  gwSession: localStorage.getItem(STORAGE_KEYS.gwSession) || '',
  repos: loadJson(STORAGE_KEYS.repos, DEFAULT_REPOS),
  activeRepo: localStorage.getItem(STORAGE_KEYS.activeRepo) || DEFAULT_REPOS[0],
  // 'gaeo' (Personal Assistant across all floors) OR 'manager:<owner/repo>' (dedicated floor manager)
  activeContact: localStorage.getItem(STORAGE_KEYS.activeContact) || 'gaeo',
  previewUrls: loadJson(STORAGE_KEYS.previewUrls, DEFAULT_PREVIEW_URLS),
  previewMode: 'desktop',
  syncRepo: localStorage.getItem(STORAGE_KEYS.syncRepo) || DEFAULT_SYNC_REPO,
  vaultPass: localStorage.getItem(STORAGE_KEYS.vaultPass) || '',
  repoVisibility: {},
  model: initialSavedModel,
  mode: normalizeMode(localStorage.getItem(STORAGE_KEYS.mode) || 'agent'),
  fastProvider: initialSavedModel,
  fastKey: localStorage.getItem(STORAGE_KEYS.fastKey) || '',
  thinkingEffort: localStorage.getItem(STORAGE_KEYS.thinkingEffort) || 'medium',
  agBridgeUrl: localStorage.getItem(STORAGE_KEYS.agBridgeUrl) || '',
  agBridgeToken: localStorage.getItem(STORAGE_KEYS.agBridgeToken) || '',
  liveUsage: loadJson(STORAGE_KEYS.liveUsage, null),
  bridgeInfo: null,
  bridgeSyncing: false,
  threads: [],
  activeThread: null,
  messages: [],
  fastMessages: [],
  pendingAttachments: [],
  artifacts: [],
  editingArtifactId: null,
  outbox: loadJson(STORAGE_KEYS.outbox, []),
  pollTimer: null,
  isGenerating: false,
  activeAbort: null,
  promptQueue: [],
  directLineCollapsed: localStorage.getItem('devconsole_direct_collapsed') === '1',
  directLineOrder: loadJson('devconsole_direct_order', []),
  reorderDirectMode: false,
  reorderChatsMode: false,
  chatsCollapsed: localStorage.getItem('devconsole_chats_collapsed') === '1',
  chatsExpanded: false,
  chatOrder: loadJson('devconsole_chat_order', []),
  notifyEnabled: localStorage.getItem('devconsole_notify_enabled') === '1',
  webSearchEnabled: localStorage.getItem('devconsole_web_search') !== '0',
  activeAgentJob: null,
  previewActiveRepo: null
};

const els = {
  sidebar: document.getElementById('sidebar'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  menuBtn: document.getElementById('menuBtn'),
  closeSidebarBtn: document.getElementById('closeSidebarBtn'),
  leaderList: document.getElementById('leaderList'),
  toggleDirectLineBtn: document.getElementById('toggleDirectLineBtn'),
  reorderDirectLineBtn: document.getElementById('reorderDirectLineBtn'),
  toggleChatsBtn: document.getElementById('toggleChatsBtn'),
  reorderChatsBtn: document.getElementById('reorderChatsBtn'),
  topbarMoreBtn: document.getElementById('topbarMoreBtn'),
  topbarActions: document.getElementById('topbarActions'),
  openNewRepoBtn: document.getElementById('openNewRepoBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  refreshThreadsBtn: document.getElementById('refreshThreadsBtn'),
  threadList: document.getElementById('threadList'),
  networkBadge: document.getElementById('networkBadge'),
  networkBadgeText: document.getElementById('networkBadgeText'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  chatTitle: document.getElementById('chatTitle'),
  chatSubtitle: document.getElementById('chatSubtitle'),
  emptyHeading: document.getElementById('emptyHeading'),
  emptySubtext: document.getElementById('emptySubtext'),
  openPreviewBtn: document.getElementById('openPreviewBtn'),
  openArtifactsBtn: document.getElementById('openArtifactsBtn'),
  artifactsBadgeText: document.getElementById('artifactsBadgeText'),
  artifactsCountDot: document.getElementById('artifactsCountDot'),
  sidebarArtifactsDot: document.getElementById('sidebarArtifactsDot'),
  openIdeasBtn: document.getElementById('openIdeasBtn'),
  ideasModal: document.getElementById('ideasModal'),
  closeIdeasBtn: document.getElementById('closeIdeasBtn'),
  ideasFilterRow: document.getElementById('ideasFilterRow'),
  ideasCatalogBody: document.getElementById('ideasCatalogBody'),
  scheduleToggleBtn: document.getElementById('scheduleToggleBtn'),
  scheduleToggleText: document.getElementById('scheduleToggleText'),
  copyChatBtn: document.getElementById('copyChatBtn'),
  notifyBtn: document.getElementById('notifyBtn'),
  notifyDot: document.getElementById('notifyDot'),
  gaeoToast: document.getElementById('gaeoToast'),
  lockAppBtn: document.getElementById('lockAppBtn'),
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
  modeAskBtn: document.getElementById('modeAskBtn'),
  modePlanBtn: document.getElementById('modePlanBtn'),
  modeAgentBtn: document.getElementById('modeAgentBtn'),
  cloudModelPill: document.getElementById('cloudModelPill'),
  modelSelect: document.getElementById('modelSelect'),
  fastModelPill: document.getElementById('fastModelPill'),
  fastModelSelect: document.getElementById('fastModelSelect'),
  effortPill: document.getElementById('effortPill'),
  effortSelect: document.getElementById('effortSelect'),
  webSearchBtn: document.getElementById('webSearchBtn'),
  openModelsBtn: document.getElementById('openModelsBtn'),
  quotaBarWrap: document.getElementById('quotaBarWrap'),
  quotaBarLabel: document.getElementById('quotaBarLabel'),
  quotaBarPct: document.getElementById('quotaBarPct'),
  quotaBarFill: document.getElementById('quotaBarFill'),
  refreshQuotaBtn: document.getElementById('refreshQuotaBtn'),
  modelsModal: document.getElementById('modelsModal'),
  closeModelsBtn: document.getElementById('closeModelsBtn'),
  modelsCatalogBody: document.getElementById('modelsCatalogBody'),
  muteEmailsBtn: document.getElementById('muteEmailsBtn'),
  composerForm: document.getElementById('composerForm'),
  promptQueueBar: document.getElementById('promptQueueBar'),
  composerAttachments: document.getElementById('composerAttachments'),
  chatFileInput: document.getElementById('chatFileInput'),
  promptInput: document.getElementById('promptInput'),
  stopBtn: document.getElementById('stopBtn'),
  sendBtn: document.getElementById('sendBtn'),
  artifactsModal: document.getElementById('artifactsModal'),
  artifactsWorkspaceLabel: document.getElementById('artifactsWorkspaceLabel'),
  closeArtifactsBtn: document.getElementById('closeArtifactsBtn'),
  artifactFileInput: document.getElementById('artifactFileInput'),
  newArtifactBtn: document.getElementById('newArtifactBtn'),
  artifactEditor: document.getElementById('artifactEditor'),
  artifactNameInput: document.getElementById('artifactNameInput'),
  artifactContentInput: document.getElementById('artifactContentInput'),
  cancelArtifactBtn: document.getElementById('cancelArtifactBtn'),
  saveArtifactBtn: document.getElementById('saveArtifactBtn'),
  artifactList: document.getElementById('artifactList'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  tokenInput: document.getElementById('tokenInput'),
  reposInput: document.getElementById('reposInput'),
  previewUrlsInput: document.getElementById('previewUrlsInput'),
  syncRepoInput: document.getElementById('syncRepoInput'),
  vaultPassInput: document.getElementById('vaultPassInput'),
  aiVaultPassQuickInput: document.getElementById('aiVaultPassQuickInput'),
  keychainStatusChip: document.getElementById('keychainStatusChip'),
  unlockKeychainBtn: document.getElementById('unlockKeychainBtn'),
  saveKeychainBtn: document.getElementById('saveKeychainBtn'),
  fastProviderSelect: document.getElementById('fastProviderSelect'),
  fastKeyInput: document.getElementById('fastKeyInput'),
  settingsEffortChip: document.getElementById('settingsEffortChip'),
  settingsEffortSwitch: document.getElementById('settingsEffortSwitch'),
  agBridgeUrlInput: document.getElementById('agBridgeUrlInput'),
  agBridgeTokenInput: document.getElementById('agBridgeTokenInput'),
  bridgeStatusChip: document.getElementById('bridgeStatusChip'),
  testBridgeBtn: document.getElementById('testBridgeBtn'),
  bridgeLiveSummary: document.getElementById('bridgeLiveSummary'),
  resetTimerCountdownChip: document.getElementById('resetTimerCountdownChip'),
  resetHoursInput: document.getElementById('resetHoursInput'),
  resetMinsInput: document.getElementById('resetMinsInput'),
  saveResetTimerBtn: document.getElementById('saveResetTimerBtn'),
  stopResetTimerBtn: document.getElementById('stopResetTimerBtn'),
  resetTimerHint: document.getElementById('resetTimerHint'),
  appPasscodeInput: document.getElementById('appPasscodeInput'),
  savePasscodeBtn: document.getElementById('savePasscodeBtn'),
  settingsStatus: document.getElementById('settingsStatus'),
  clearCacheBtn: document.getElementById('clearCacheBtn'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  previewModal: document.getElementById('previewModal'),
  previewHeading: document.getElementById('previewHeading'),
  previewRefreshBtn: document.getElementById('previewRefreshBtn'),
  previewModeDesktopBtn: document.getElementById('previewModeDesktopBtn'),
  previewModeMobileBtn: document.getElementById('previewModeMobileBtn'),
  previewOpenExtBtn: document.getElementById('previewOpenExtBtn'),
  closePreviewBtn: document.getElementById('closePreviewBtn'),
  previewUrlBarInput: document.getElementById('previewUrlBarInput'),
  previewProjectTabs: document.getElementById('previewProjectTabs'),
  previewGoBtn: document.getElementById('previewGoBtn'),
  previewStageWrap: document.getElementById('previewStageWrap'),
  previewScaleBox: document.getElementById('previewScaleBox'),
  previewFrame: document.getElementById('previewFrame'),
  newRepoModal: document.getElementById('newRepoModal'),
  closeNewRepoBtn: document.getElementById('closeNewRepoBtn'),
  cancelNewRepoBtn: document.getElementById('cancelNewRepoBtn'),
  newRepoNameInput: document.getElementById('newRepoNameInput'),
  newRepoDescInput: document.getElementById('newRepoDescInput'),
  newRepoVisibilitySelect: document.getElementById('newRepoVisibilitySelect'),
  newRepoPromptInput: document.getElementById('newRepoPromptInput'),
  newRepoWorkflowCheck: document.getElementById('newRepoWorkflowCheck'),
  newRepoStatus: document.getElementById('newRepoStatus'),
  createRepoSubmitBtn: document.getElementById('createRepoSubmitBtn')
};

const gaeoBuddy = initGaeoBuddy();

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
  return stripToolProtocol(String(text ?? ''))
    .replace(/<context_artifacts>[\s\S]*?<\/context_artifacts>\s*/gi, '')
    .replace(/\[create_repo\s+[^\]]+\]/gi, '')
    .replace(/\[model:[^\]]+\]/g, '')
    .replace(/\[role:[^\]]+\]/g, '')
    .replace(/^\/(oc|opencode)\s+/i, '')
    .replace(/^###\s*OpenCode Summary\s*\(`[^`]+`\)\s*/i, '')
    .replace(/^###\s*Gaeo(?:\s*\([^)]+\))?\s*\(`[^`]+`\)\s*/i, '')
    .replace(/^###\s*[^\n`]+Manager\s*\(`[^`]+`\)\s*/i, '')
    .trim();
}

function extractCreateRepoActions(text) {
  const out = [];
  const re = /\[create_repo\s+([^\]]+)\]/gi;
  let m;
  while ((m = re.exec(String(text ?? ''))) !== null) {
    const attrs = m[1];
    const getAttr = (k) => {
      const am = attrs.match(new RegExp(`${k}=(?:"([^"]*)"|'([^']*)'|(\\S+))`, 'i'));
      return am ? (am[1] ?? am[2] ?? am[3] ?? '').trim() : '';
    };
    const name = getAttr('name').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!name) continue;
    out.push({
      name,
      isPrivate: getAttr('private').toLowerCase() !== 'false',
      description: getAttr('description'),
      task: getAttr('task')
    });
  }
  return out;
}

function extractModelFromText(text) {
  const m1 = String(text ?? '').match(/\[model:([^\]]+)\]/i);
  if (m1) return m1[1];
  const m2 = String(text ?? '').match(/\(`(opencode\/[^`]+)`\)/i);
  if (m2) return m2[1];
  return null;
}

function isGaeoContact() {
  return state.activeContact === 'gaeo';
}

function activeContactInfo() {
  if (isGaeoContact()) {
    return {
      id: 'gaeo',
      roleTag: 'gaeo',
      name: 'GAEO',
      subtitle: 'Personal Assistant · All Floors',
      repo: state.activeRepo,
      persona: GAEO_PERSONA,
      allProjects: true
    };
  }
  const repo = state.activeContact.replace(/^manager:/, '') || state.activeRepo;
  const proj = projectDisplayName(repo);
  return {
    id: `manager:${repo}`,
    roleTag: 'manager',
    name: `${proj} Manager`,
    subtitle: `Floor Manager · ${repo}`,
    repo,
    persona: managerPersonaFor(repo),
    allProjects: false
  };
}

function fastChatStorageKey() {
  if (state.activeThread) {
    return STORAGE_KEYS.fastChatPrefix + `${state.activeRepo}_issue_${state.activeThread.number}`;
  }
  const c = activeContactInfo();
  return STORAGE_KEYS.fastChatPrefix + c.id;
}

function draftStorageKey() {
  if (state.activeThread) {
    return STORAGE_KEYS.draftPrefix + `${state.activeRepo}_issue_${state.activeThread.number}`;
  }
  const c = activeContactInfo();
  return STORAGE_KEYS.draftPrefix + c.id;
}

function resizePromptInput() {
  if (!els.promptInput) return;
  els.promptInput.style.height = 'auto';
  if (els.promptInput.value) {
    els.promptInput.style.height = Math.min(els.promptInput.scrollHeight, 140) + 'px';
  }
}

function savePromptDraft(val = els.promptInput?.value, key = draftStorageKey()) {
  if (typeof val !== 'string') return;
  try {
    if (val.length > 0) {
      localStorage.setItem(key, val);
    } else {
      localStorage.removeItem(key);
    }
  } catch { /* ignore storage quota errors */ }
}

function clearPromptDraft(key = draftStorageKey(), { clearInput = true } = {}) {
  try {
    localStorage.removeItem(key);
  } catch { /* ignore */ }
  if (clearInput && els.promptInput) {
    els.promptInput.value = '';
    resizePromptInput();
  }
}

function restorePromptDraft() {
  if (!els.promptInput) return;
  let saved = '';
  try {
    saved = localStorage.getItem(draftStorageKey()) || '';
  } catch { /* ignore */ }
  els.promptInput.value = saved;
  resizePromptInput();
  if (saved) requestAnimationFrame(resizePromptInput);
}

let gatewayAutoUnlockPromise = null;
async function ensureGatewaySessionAuto() {
  if (String(state.gwSession || '').trim()) return true;
  const pass = String(state.vaultPass || '').trim();
  if (!pass || !navigator.onLine) return false;
  if (gatewayAutoUnlockPromise) return gatewayAutoUnlockPromise;
  gatewayAutoUnlockPromise = (async () => {
    try {
      const gwRes = await unlockViaGatewayPassword(pass);
      if (gwRes.ok) {
        state.gwSession = localStorage.getItem(STORAGE_KEYS.gwSession) || state.gwSession;
        state.token = localStorage.getItem(STORAGE_KEYS.token) || state.token;
        state.agBridgeUrl = localStorage.getItem(STORAGE_KEYS.agBridgeUrl) || state.agBridgeUrl;
        state.agBridgeToken = localStorage.getItem(STORAGE_KEYS.agBridgeToken) || state.agBridgeToken;
        state.previewUrls = loadJson(STORAGE_KEYS.previewUrls, DEFAULT_PREVIEW_URLS);
        updatePreviewButton();
        updateBridgeStatusUi();
        if (state.agBridgeUrl && state.agBridgeToken) {
          syncAntigravityBridge({ force: false, quiet: true });
        }
        return Boolean(String(state.gwSession || '').trim());
      }
      return false;
    } catch {
      return false;
    } finally {
      gatewayAutoUnlockPromise = null;
    }
  })();
  return gatewayAutoUnlockPromise;
}

function extractRoleFromText(text) {
  const m = String(text ?? '').match(/\[role:([a-z]+)\]/i);
  if (m) {
    const r = m[1].toLowerCase();
    if (r === 'manager') return `${projectDisplayName(state.activeRepo)} Manager`;
    if (r === 'gaeo') return 'GAEO';
  }
  return activeContactInfo().name;
}

function extractPrRefs(text, fallbackRepo) {
  const re = /https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/gi;
  const seen = new Map();
  let match;
  while ((match = re.exec(String(text ?? ''))) !== null) {
    const repo = match[1] || fallbackRepo;
    const num = Number(match[2]);
    seen.set(`${repo}#${num}`, { repo, number: num });
  }
  return [...seen.values()];
}

function extractPreviewUrls(text) {
  const s = String(text ?? '');
  const found = new Set();
  const explicit = /Live Preview:\s*\*?\*?\s*(https:\/\/[^\s)<]+)/gi;
  let m;
  while ((m = explicit.exec(s)) !== null) found.add(m[1].replace(/[.,;]+$/, ''));
  const hosted = /https:\/\/[a-zA-Z0-9.-]+\.(?:pages\.dev|vercel\.app|onrender\.com|netlify\.app|github\.io)(?:\/[^\s)<]*)?/gi;
  while ((m = hosted.exec(s)) !== null) found.add(m[0].replace(/[.,;]+$/, ''));
  return [...found];
}

function latestPreviewUrlInChat() {
  const all = getUnifiedMessages();
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i].role !== 'assistant') continue;
    const urls = extractPreviewUrls(all[i].body);
    if (urls.length) return urls[0];
  }
  return '';
}

function previewUrlForRepo(repo) {
  const map = state.previewUrls || {};
  return map[repo] || DEFAULT_PREVIEW_URLS[repo] || '';
}

function updatePreviewButton() {
  const contact = activeContactInfo();
  const url = latestPreviewUrlInChat() || previewUrlForRepo(contact.repo);
  // Always keep Preview available for every project
  els.openPreviewBtn.classList.remove('hidden');
  els.openPreviewBtn.title = url ? `Desktop Preview: ${url}` : `Set & open Desktop Preview for ${projectDisplayName(contact.repo)}`;
}

let previewCheckToken = 0;

function applyPreviewScale() {
  if (els.previewModal.classList.contains('hidden')) return;
  const wrap = els.previewStageWrap;
  const box = els.previewScaleBox;
  const frame = els.previewFrame;
  const availW = Math.max(260, wrap.clientWidth - 24);
  const availH = Math.max(240, wrap.clientHeight - 24);

  const isMobile = state.previewMode === 'mobile';
  const targetW = isMobile ? 390 : 1440;
  const scale = Math.min(1, availW / targetW);
  const targetH = isMobile ? 844 : Math.max(900, Math.round(availH / scale));

  frame.style.width = `${targetW}px`;
  frame.style.height = `${targetH}px`;
  frame.style.transform = `scale(${scale})`;
  if (box) {
    box.style.width = `${Math.round(targetW * scale)}px`;
    box.style.height = `${Math.round(targetH * scale)}px`;
  }
  els.previewModeDesktopBtn.classList.toggle('active', !isMobile);
  els.previewModeMobileBtn.classList.toggle('active', isMobile);
}

function showPreviewFallback(heading, bodyHtml) {
  els.previewFrame.src = 'about:blank';
  els.previewFrame.srcdoc = `<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#08090c;color:#cbd5e1;font-family:-apple-system,BlinkMacSystemFont,Inter,sans-serif;text-align:center;padding:40px;box-sizing:border-box;"><div style="max-width:560px;"><h2 style="margin:0 0 12px;color:#b8ff3b;font-size:28px;">${escapeHtml(heading)}</h2><p style="margin:0;color:#94a3b8;font-size:18px;line-height:1.55;">${bodyHtml}</p></div></body></html>`;
}

function loadPreviewUrl(cleanUrl, { forceReload = false } = {}) {
  const token = ++previewCheckToken;
  if (!/^https?:\/\//i.test(cleanUrl)) {
    els.previewOpenExtBtn.href = '#';
    els.previewOpenExtBtn.classList.add('hidden');
    showPreviewFallback(
      'No Live Preview URL Set Yet',
      'Paste a Render, Cloudflare Pages, Vercel, or GitHub Pages URL in the bar above and tap the arrow button.'
    );
    return;
  }

  els.previewOpenExtBtn.href = cleanUrl;
  els.previewOpenExtBtn.classList.remove('hidden');
  els.previewFrame.removeAttribute('srcdoc');
  if (forceReload) {
    els.previewFrame.src = 'about:blank';
    setTimeout(() => {
      if (token !== previewCheckToken || els.previewModal.classList.contains('hidden')) return;
      els.previewFrame.src = cleanUrl;
    }, 45);
  } else {
    els.previewFrame.src = cleanUrl;
  }

  // Detect undeployed / unreachable URLs so users aren't left with a blank screen
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  fetch(cleanUrl, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
    .catch(() => {
      if (token !== previewCheckToken || els.previewModal.classList.contains('hidden')) return;
      showPreviewFallback(
        'Preview Unavailable or Waking Up',
        `Could not reach <code style="color:#e2e8f0;">${escapeHtml(cleanUrl)}</code>.<br/><br/>Render free instances may take ~20–30s to wake from sleep — tap the <strong>Refresh</strong> icon above or open it in a new tab.`
      );
    })
    .finally(() => clearTimeout(timer));
}

function renderPreviewProjectTabs(selectedRepo) {
  if (!els.previewProjectTabs) return;
  const allRepos = [...new Set([...state.repos, SELF_DEV_REPO])];
  els.previewProjectTabs.innerHTML = allRepos.map((repo) => {
    const active = repo === selectedRepo ? 'active' : '';
    const label = isSelfDevRepo(repo) ? 'GAEO App' : projectDisplayName(repo);
    return `<button type="button" class="preview-proj-tab ${active}" data-prev-repo="${escapeHtml(repo)}">${escapeHtml(label)}</button>`;
  }).join('');

  els.previewProjectTabs.querySelectorAll('.preview-proj-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const repo = btn.dataset.prevRepo;
      state.previewActiveRepo = repo;
      const url = previewUrlForRepo(repo);
      els.previewHeading.textContent = `${isSelfDevRepo(repo) ? 'GAEO App' : projectDisplayName(repo)} · Preview`;
      els.previewUrlBarInput.value = url;
      renderPreviewProjectTabs(repo);
      loadPreviewUrl(url);
    });
  });
}

function openPreviewModal(url, title = 'Desktop Preview', repo = null) {
  const targetRepo = repo || activeContactInfo().repo || state.activeRepo;
  state.previewActiveRepo = targetRepo;
  const cleanUrl = String(url || previewUrlForRepo(targetRepo) || '').trim();
  els.previewHeading.textContent = title;
  els.previewUrlBarInput.value = cleanUrl;
  renderPreviewProjectTabs(targetRepo);
  openAnimatedModal(els.previewModal, { onClose: closePreviewModal });
  requestAnimationFrame(applyPreviewScale);
  loadPreviewUrl(cleanUrl);
}

function closePreviewModal() {
  previewCheckToken++;
  closeAnimatedModal(els.previewModal, {
    afterClose: () => {
      els.previewFrame.removeAttribute('srcdoc');
      els.previewFrame.src = 'about:blank';
    }
  });
}

const SAFE_WEB_PROTOCOLS = new Set(['https:', 'http:']);
const SAFE_APP_PROTOCOLS = new Set([
  'mailto:', 'tel:', 'sms:', 'facetime:', 'facetime-audio:',
  'calshow:', 'mobilenotes:', 'x-apple-reminderkit:', 'shortcuts:', 'music:', 'maps:',
  'spotify:', 'youtube:', 'vnd.youtube:', 'instagram:', 'whatsapp:', 'fb-messenger:', 'messenger:',
  'discord:', 'notion:', 'slack:', 'figma:', 'github:', 'vscode:', 'cursor:',
  'comgooglemaps:', 'googlegmail:', 'googledrive:', 'googledocs:', 'googlesheets:', 'googlechrome:',
  'tiktok:', 'tg:', 'reddit:', 'twitter:', 'x:', 'twitch:', 'zoomus:', 'obsidian:', 'linear:'
]);

const BARE_SLASH_APP_SCHEMES = [...SAFE_APP_PROTOCOLS]
  .filter((p) => !['mailto:', 'tel:', 'sms:', 'facetime:', 'facetime-audio:', 'calshow:'].includes(p))
  .map((p) => p.replace(/[.+*?^${}()|[\]\\]/g, '\\$&'))
  .join('|');

const BARE_LINK_SCHEME_RE = new RegExp(
  `(^|[\\s(])((?:https?:\\/\\/[^\\s<>]+|(?:${BARE_SLASH_APP_SCHEMES})\\/\\/[^\\s<>]*|(?:mailto:|tel:|sms:|facetime:|facetime-audio:)[^\\s<>]+))`,
  'gi'
);

function sanitizeRedirectUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const proto = parsed.protocol.toLowerCase();
  if (SAFE_WEB_PROTOCOLS.has(proto)) {
    return { href: trimmed, kind: 'web' };
  }
  if (SAFE_APP_PROTOCOLS.has(proto)) {
    return { href: trimmed, kind: 'app' };
  }
  return null;
}

function buildInlineLinkHtml(labelHtml, urlInfo) {
  const safeHref = escapeHtml(urlInfo.href);
  if (urlInfo.kind === 'web') {
    return `<a class="msg-inline-link is-web" href="${safeHref}" target="_blank" rel="noopener noreferrer" data-redirect-kind="web">${labelHtml}</a>`;
  }
  return `<a class="msg-inline-link is-app" href="${safeHref}" data-redirect-kind="app">${labelHtml}</a>`;
}

function buildInlineRedirectPrompt() {
  const liveEntries = Object.entries({ ...DEFAULT_PREVIEW_URLS, ...(state.previewUrls || {}) })
    .filter(([, u]) => /^https?:\/\//i.test(String(u || '')))
    .map(([r, u]) => `${projectDisplayName(r)}: ${u}`)
    .join(' | ');
  return [
    'INLINE LINKS & APP REDIRECTS:',
    '- Whenever you direct Ricksmer to open a website, live app, GitHub repo/PR, or native iPhone/desktop app, format the name directly inside your sentence as an inline Markdown link `[Name](url)` — never leave it unlinked or dump raw bare URLs.',
    '- For web apps with iOS Universal Links, prefer `https://` URLs (e.g. `[YouTube](https://youtube.com)`, `[Spotify](https://open.spotify.com)`, `[GitHub](https://github.com/Ricksmer)`, `[Google Maps](https://maps.google.com)`, `[Discord](https://discord.com/app)`, `[Notion](https://notion.so)`).',
    '- For direct native iPhone/local apps, use their app URL scheme (e.g. `[Spotify](spotify://)`, `[Apple Notes](mobilenotes://)`, `[Calendar](calshow:)`, `[Reminders](x-apple-reminderkit://)`, `[WhatsApp](whatsapp://)`, `[Instagram](instagram://)`, `[VS Code](vscode://)`, `[Shortcut](shortcuts://run-shortcut?name=...)`, `[Email](mailto:...)`, `[Call](tel:...)`, `[SMS](sms:...)`).',
    liveEntries ? `- Known live project URLs: ${liveEntries}` : ''
  ].filter(Boolean).join('\n');
}

function renderMarkdown(raw) {
  const codeBlocks = [];
  let text = String(raw ?? '').replace(/\r\n/g, '\n');

  text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: lang || 'code', code: code.replace(/\n$/, '') });
    return `@@CODEBLOCK_${idx}@@`;
  });

  const lines = text.split('\n');
  const html = [];
  let inList = false;

  const formatSimpleInline = (str) => {
    let out = escapeHtml(str);
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return out;
  };

  const inlineFormat = (line) => {
    const inlineCodes = [];
    const inlineLinks = [];

    // 1. Protect inline code spans so URLs/underscores inside backticks aren't touched
    let s = String(line ?? '').replace(/`([^`]+)`/g, (_, code) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE_${idx}\u0000`;
    });

    // 2. Parse Markdown links [label](url) with balanced single-level parens & safe protocol allowlist
    s = s.replace(/\[([^\]]+)\]\(((?:[^\s()]+|\([^\s()]*\))+)\)/g, (full, label, href) => {
      const info = sanitizeRedirectUrl(href);
      if (!info) return label;
      const idx = inlineLinks.length;
      const labelHtml = formatSimpleInline(label);
      inlineLinks.push(buildInlineLinkHtml(labelHtml, info));
      return `\u0000LINK_${idx}\u0000`;
    });

    // 3. Auto-link bare web URLs & explicit native app schemes, preserving trailing punctuation
    s = s.replace(BARE_LINK_SCHEME_RE, (full, prefix, rawHref) => {
      let cleanHref = rawHref;
      let trailing = '';
      while (cleanHref.length > 1 && /[.,;!?)\]}'"]$/.test(cleanHref)) {
        const ch = cleanHref[cleanHref.length - 1];
        if (ch === ')' && (cleanHref.match(/\(/g) || []).length >= (cleanHref.match(/\)/g) || []).length) break;
        trailing = ch + trailing;
        cleanHref = cleanHref.slice(0, -1);
      }
      const info = sanitizeRedirectUrl(cleanHref);
      if (!info) return full;
      const idx = inlineLinks.length;
      inlineLinks.push(buildInlineLinkHtml(escapeHtml(info.href), info));
      return `${prefix}\u0000LINK_${idx}\u0000${trailing}`;
    });

    // 4. Escape remaining text & apply bold/italic
    s = formatSimpleInline(s);

    // 5. Restore protected links and inline code spans
    s = s.replace(/\u0000LINK_(\d+)\u0000/g, (_, i) => inlineLinks[Number(i)] || '');
    s = s.replace(/\u0000CODE_(\d+)\u0000/g, (_, i) => inlineCodes[Number(i)] || '');
    return s;
  };

  for (const line of lines) {
    const cbMatch = line.trim().match(/^@@CODEBLOCK_(\d+)@@$/);
    if (cbMatch) {
      if (inList) { html.push('</ul>'); inList = false; }
      const block = codeBlocks[Number(cbMatch[1])];
      html.push(
        `<div class="code-block"><div class="code-block-head"><span>${escapeHtml(block.lang)}</span><button type="button" class="copy-code-btn" data-copy="${encodeURIComponent(block.code)}">${ICONS.copy}<span>Copy</span></button></div><pre><code>${escapeHtml(block.code)}</code></pre></div>`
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
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const res = await fetch(`https://api.github.com${path}`, { cache: 'no-store', ...options, headers });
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

// ---------- Artifacts Vault ----------

function loadArtifacts() {
  state.artifacts = loadJson(STORAGE_KEYS.artifactsPrefix + state.activeRepo, []);
  updateArtifactsBadge();
  renderArtifacts();
}

async function isRepoPrivate(repo) {
  if (repo in state.repoVisibility) return state.repoVisibility[repo];
  try {
    const meta = await ghFetch(`/repos/${repo}`);
    const priv = meta?.private === true;
    state.repoVisibility[repo] = priv;
    return priv;
  } catch {
    return false;
  }
}

async function pullSyncedArtifactsForRepo(repo) {
  if (!navigator.onLine || !state.token || !state.syncRepo || !repo) return;
  const filePath = `.gaeo-vault/${repo.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`;
  try {
    const syncIsPrivate = await isRepoPrivate(state.syncRepo);
    if (!syncIsPrivate) return;
    const res = await ghFetch(`/repos/${state.syncRepo}/contents/${filePath}`);
    if (!res?.content) return;
    const bin = atob(res.content.replace(/\n/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const envelope = JSON.parse(new TextDecoder().decode(bytes));
    const remote = await decryptVaultPayload(envelope, state.vaultPass);
    if (!Array.isArray(remote?.artifacts)) return;
    const localItems = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
    const localTs = Number(localStorage.getItem('devconsole_vault_ts_' + repo) || 0);
    const remoteTs = Number(remote.updatedAt || 0);
    if (remoteTs > localTs || (!localItems.length && remote.artifacts.length)) {
      if (Array.isArray(remote.folders)) saveJson('devconsole_folders_' + repo, remote.folders);
      saveJson(STORAGE_KEYS.artifactsPrefix + repo, remote.artifacts);
      if (Array.isArray(remote.edges)) saveJson('devconsole_edges_' + repo, remote.edges);
      localStorage.setItem('devconsole_vault_ts_' + repo, String(remoteTs || Date.now()));
      if (repo === state.activeRepo) loadArtifacts();
      else updateArtifactsBadge();
    }
  } catch { /* vault not yet synced or locked */ }
}

async function pullSyncedWorkspaceRepos() {
  if (!navigator.onLine || !state.token || !state.syncRepo) return;
  try {
    const syncIsPrivate = await isRepoPrivate(state.syncRepo);
    if (!syncIsPrivate) return;
    const res = await ghFetch(`/repos/${state.syncRepo}/contents/.gaeo-vault/_workspace_repos.json`);
    if (!res?.content) return;
    const bin = atob(res.content.replace(/\n/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const envelope = JSON.parse(new TextDecoder().decode(bytes));
    const remote = await decryptVaultPayload(envelope, state.vaultPass);
    if (!Array.isArray(remote?.repos) || !remote.repos.length) return;
    const localTs = Number(localStorage.getItem('devconsole_repos_ts') || 0);
    const remoteTs = Number(remote.updatedAt || 0);
    let changed = false;
    if (remoteTs > localTs) {
      const merged = [...new Set([...remote.repos, ...DEFAULT_REPOS])];
      if (JSON.stringify(merged) !== JSON.stringify(state.repos)) {
        state.repos = merged;
        saveJson(STORAGE_KEYS.repos, state.repos);
        changed = true;
      }
      if (remote.previewUrls && typeof remote.previewUrls === 'object') {
        state.previewUrls = { ...DEFAULT_PREVIEW_URLS, ...(state.previewUrls || {}), ...remote.previewUrls };
        saveJson(STORAGE_KEYS.previewUrls, state.previewUrls);
      }
      localStorage.setItem('devconsole_repos_ts', String(remoteTs));
    }
    if (changed) {
      renderRepoSelect();
      updatePreviewButton();
    }
  } catch { /* workspace sync not initialized yet */ }
}

async function pushSyncedWorkspaceRepos() {
  localStorage.setItem('devconsole_repos_ts', String(Date.now()));
  if (!navigator.onLine || !state.token || !state.syncRepo) return;
  try {
    const syncIsPrivate = await isRepoPrivate(state.syncRepo);
    if (!syncIsPrivate) return;
    const filePath = '.gaeo-vault/_workspace_repos.json';
    let sha = null;
    try {
      const existing = await ghFetch(`/repos/${state.syncRepo}/contents/${filePath}`);
      if (existing?.sha) sha = existing.sha;
    } catch { /* creating new */ }
    const rawObj = {
      repos: state.repos,
      previewUrls: state.previewUrls || {},
      updatedAt: Date.now()
    };
    const payloadObj = state.vaultPass ? await encryptVaultPayload(rawObj, state.vaultPass) : rawObj;
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    let bin = '';
    for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]);
    const body = {
      message: 'chore(gaeo): sync workspace projects',
      content: btoa(bin)
    };
    if (sha) body.sha = sha;
    await ghFetch(`/repos/${state.syncRepo}/contents/${filePath}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  } catch { /* best-effort background sync */ }
}

async function pushSyncedAiKeychain(passOverride = null) {
  const pass = String(passOverride ?? state.vaultPass ?? '').trim();
  if (!navigator.onLine || !state.token || !state.syncRepo) {
    return { ok: false, error: 'Connect GitHub and a private sync repo first.' };
  }
  if (pass.length < 4) {
    return { ok: false, error: 'Enter a Master Vault Password (at least 4 characters).' };
  }
  try {
    const syncIsPrivate = await isRepoPrivate(state.syncRepo);
    if (!syncIsPrivate) {
      return { ok: false, error: `Sync repo (${state.syncRepo}) must be private to store encrypted keys.` };
    }
    const filePath = '.gaeo-vault/_ai_keychain.json';
    let sha = null;
    try {
      const existing = await ghFetch(`/repos/${state.syncRepo}/contents/${filePath}`);
      if (existing?.sha) sha = existing.sha;
    } catch { /* creating new */ }

    const rawObj = {
      agBridgeUrl: state.agBridgeUrl || '',
      agBridgeToken: state.agBridgeToken || '',
      fastKey: state.fastKey || '',
      fastProvider: state.fastProvider || 'agy/gemini-4-neon',
      model: state.model || 'agy/gemini-4-neon',
      thinkingEffort: state.thinkingEffort || 'medium',
      updatedAt: Date.now()
    };
    const envelope = await encryptVaultPayload(rawObj, pass);
    const jsonBytes = new TextEncoder().encode(JSON.stringify(envelope));
    let bin = '';
    for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]);
    const body = {
      message: 'chore(gaeo): sync encrypted AI keychain',
      content: btoa(bin)
    };
    if (sha) body.sha = sha;
    await ghFetch(`/repos/${state.syncRepo}/contents/${filePath}`, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
    localStorage.setItem('devconsole_keychain_ts', String(rawObj.updatedAt));
    if (els.keychainStatusChip) {
      els.keychainStatusChip.textContent = 'Synced';
      els.keychainStatusChip.classList.add('active-chip');
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Could not save encrypted AI keychain.' };
  }
}

async function pullSyncedAiKeychain({ passOverride = null, force = false } = {}) {
  const pass = String(passOverride ?? state.vaultPass ?? '').trim();
  if (!navigator.onLine || !state.token || !state.syncRepo || !pass) {
    return { ok: false, error: 'Enter your Master Vault Password and GitHub token.' };
  }
  try {
    const syncIsPrivate = await isRepoPrivate(state.syncRepo);
    if (!syncIsPrivate) return { ok: false, error: 'Sync repo must be private.' };
    const res = await ghFetch(`/repos/${state.syncRepo}/contents/.gaeo-vault/_ai_keychain.json`);
    if (!res?.content) return { ok: false, error: 'No saved AI keychain found yet.' };
    const bin = atob(res.content.replace(/\n/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const envelope = JSON.parse(new TextDecoder().decode(bytes));
    const remote = await decryptVaultPayload(envelope, pass);
    if (!remote || typeof remote !== 'object') return { ok: false, error: 'Wrong vault password.' };

    const localTs = Number(localStorage.getItem('devconsole_keychain_ts') || 0);
    const remoteTs = Number(remote.updatedAt || 0);
    const needsFill = force || remoteTs > localTs || (!state.agBridgeUrl && !state.fastKey);
    if (needsFill) {
      if (remote.agBridgeUrl) {
        state.agBridgeUrl = String(remote.agBridgeUrl).trim().replace(/\/+$/, '');
        localStorage.setItem(STORAGE_KEYS.agBridgeUrl, state.agBridgeUrl);
      }
      if (remote.agBridgeToken) {
        state.agBridgeToken = String(remote.agBridgeToken).trim();
        localStorage.setItem(STORAGE_KEYS.agBridgeToken, state.agBridgeToken);
      }
      if (remote.fastKey) {
        state.fastKey = String(remote.fastKey).trim();
        localStorage.setItem(STORAGE_KEYS.fastKey, state.fastKey);
      }
      if (remote.fastProvider) {
        state.fastProvider = normalizeAntigravityModelId(remote.fastProvider);
        localStorage.setItem(STORAGE_KEYS.fastProvider, state.fastProvider);
      }
      if (remote.model) {
        state.model = normalizeAntigravityModelId(remote.model);
        localStorage.setItem(STORAGE_KEYS.model, state.model);
      }
      if (remote.thinkingEffort) {
        state.thinkingEffort = remote.thinkingEffort;
        localStorage.setItem(STORAGE_KEYS.thinkingEffort, state.thinkingEffort);
      }
      if (remoteTs) localStorage.setItem('devconsole_keychain_ts', String(remoteTs));

      if (els.agBridgeUrlInput) els.agBridgeUrlInput.value = state.agBridgeUrl;
      if (els.agBridgeTokenInput) els.agBridgeTokenInput.value = state.agBridgeToken;
      if (els.fastKeyInput) els.fastKeyInput.value = state.fastKey;
      if (els.fastProviderSelect && [...els.fastProviderSelect.options].some((o) => o.value === state.fastProvider)) {
        els.fastProviderSelect.value = state.fastProvider;
      }
      updateModeUi();
      updateBridgeStatusUi();
      if (state.agBridgeUrl && state.agBridgeToken) {
        syncAntigravityBridge({ force: true, quiet: true });
      }
    }
    if (els.keychainStatusChip) {
      els.keychainStatusChip.textContent = 'Unlocked';
      els.keychainStatusChip.classList.add('active-chip');
    }
    return { ok: true, applied: needsFill };
  } catch (err) {
    return { ok: false, error: /decrypt|password|operation/i.test(String(err?.message || '')) ? 'Wrong vault password or corrupted keychain.' : (err?.message || 'No saved AI keychain found.') };
  }
}

async function installWorkflowOnRepo(fullName, ownerLogin) {
  try {
    const existing = await ghFetch(`/repos/${fullName}/contents/.github/workflows/opencode.yml`);
    if (existing?.sha) return { status: 'already_installed', warning: '' };
  } catch { /* not installed yet */ }
  try {
    const repoLeaf = fullName.split('/')[1] || fullName;
    const yamlContent = buildBootstrapWorkflowYaml(repoLeaf, ownerLogin || fullName.split('/')[0]);
    const bytes = new TextEncoder().encode(yamlContent);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    await ghFetch(`/repos/${fullName}/contents/.github/workflows/opencode.yml`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'ci: bootstrap GAEO cloud agent workflow',
        content: btoa(bin)
      })
    });
    return { status: 'installed', warning: '' };
  } catch {
    return {
      status: 'skipped_scope',
      warning: 'Added project, but installing .github/workflows/opencode.yml requires the "workflow" scope on your GitHub token.'
    };
  }
}

async function addRepoToWorkspace(fullName, { isPrivate = null, previewUrl = '', switchTo = false } = {}) {
  const exactExisting = state.repos.find((r) => r.toLowerCase() === fullName.toLowerCase());
  const canonical = exactExisting || fullName;
  if (!exactExisting) {
    state.repos = [...state.repos, canonical];
    saveJson(STORAGE_KEYS.repos, state.repos);
  }
  if (typeof isPrivate === 'boolean') {
    state.repoVisibility[canonical] = isPrivate;
  }
  if (previewUrl && /^https?:\/\//i.test(previewUrl)) {
    state.previewUrls = { ...(state.previewUrls || {}), [canonical]: previewUrl };
    saveJson(STORAGE_KEYS.previewUrls, state.previewUrls);
  }
  renderRepoSelect();
  updatePreviewButton();
  pushSyncedWorkspaceRepos();
  if (switchTo) {
    switchDirectContact(`manager:${canonical}`);
  } else {
    loadThreads();
  }
  return canonical;
}

async function removeRepoFromWorkspace(fullName) {
  state.repos = state.repos.filter((r) => r.toLowerCase() !== fullName.toLowerCase());
  if (!state.repos.length) state.repos = [...DEFAULT_REPOS];
  saveJson(STORAGE_KEYS.repos, state.repos);
  if (state.activeRepo.toLowerCase() === fullName.toLowerCase()) {
    state.activeRepo = state.repos[0];
    localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  }
  if (state.activeContact.toLowerCase() === `manager:${fullName}`.toLowerCase()) {
    state.activeContact = 'gaeo';
    localStorage.setItem(STORAGE_KEYS.activeContact, 'gaeo');
  }
  renderRepoSelect();
  updatePreviewButton();
  pushSyncedWorkspaceRepos();
  loadThreads();
}

async function dispatchCloudAgentTask(fullName, task, modelOverride = null) {
  const model = modelOverride || state.model || 'opencode/nemotron-3.5-super-vl-free';
  const title = task.length > 64 ? task.slice(0, 61) + '...' : task;
  const body = `/oc [role:manager] [model:${model}]\n${task}`;
  const created = await ghFetch(`/repos/${fullName}/issues`, {
    method: 'POST',
    body: JSON.stringify({ title, body })
  });
  return { number: created.number, title: created.title, html_url: created.html_url, repo: fullName };
}

async function pullSyncedArtifacts() {
  if (!navigator.onLine || !state.token || !state.syncRepo) return;
  await Promise.all([
    pullSyncedWorkspaceRepos(),
    state.vaultPass ? pullSyncedAiKeychain({ force: false }) : Promise.resolve()
  ]);
  // Pull active repo first, then all other configured repos so mobile always has every workspace's artifacts ready
  const ordered = [state.activeRepo, ...state.repos.filter((r) => r !== state.activeRepo)];
  for (const repo of ordered) {
    await pullSyncedArtifactsForRepo(repo);
  }
  updateArtifactsBadge();
}

function saveArtifacts() {
  saveJson(STORAGE_KEYS.artifactsPrefix + state.activeRepo, state.artifacts);
  updateArtifactsBadge();
  renderArtifacts();
}

function updateArtifactsBadge() {
  const contact = activeContactInfo();
  let activeCount = 0;
  if (contact.allProjects) {
    const seen = new Set();
    for (const repo of state.repos) {
      const items = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
      for (const a of items) {
        if (a?.enabled && !seen.has(a.id)) {
          seen.add(a.id);
          activeCount++;
        }
      }
    }
  } else {
    activeCount = state.artifacts.filter((a) => a.enabled).length;
  }
  els.artifactsBadgeText.textContent = activeCount > 0 ? `Artifacts (${activeCount})` : 'Artifacts';
  els.artifactsCountDot.textContent = String(activeCount);
  els.artifactsCountDot.classList.toggle('hidden', activeCount === 0);
  els.openArtifactsBtn.classList.toggle('active', activeCount > 0);
  if (els.sidebarArtifactsDot) {
    els.sidebarArtifactsDot.textContent = String(activeCount);
    els.sidebarArtifactsDot.classList.toggle('hidden', activeCount === 0);
  }
}

function compileArtifactsForRepo(repo, maxChars = 8000) {
  const items = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
  const active = items.filter((a) => a.enabled && a.content?.trim());
  if (!active.length) return '';

  const edges = loadJson('devconsole_edges_' + repo, []);
  const byId = new Map(active.map((a) => [a.id, a]));
  const activeEdges = edges.filter((e) => byId.has(e.from) && byId.has(e.to));

  let out = `=== Workspace: ${repo} ===\n`;
  if (activeEdges.length) {
    out += 'Connections:\n';
    for (const e of activeEdges) {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      out += `- ${a.folder || 'General'}/${a.name} --[${e.label || 'relates to'}]--> ${b.folder || 'General'}/${b.name}\n`;
    }
    out += '\n';
  }

  for (const a of active) {
    const chunk = `--- ${a.folder || 'General'}/${a.name} ---\n${a.content.trim()}\n\n`;
    if (out.length + chunk.length > maxChars) {
      out += chunk.slice(0, Math.max(0, maxChars - out.length));
      break;
    }
    out += chunk;
  }
  return out.trim();
}

function compileActiveArtifacts(maxChars = 12000) {
  const contact = activeContactInfo();
  // GAEO sees artifacts across ALL projects/floors; a Floor Manager focuses strictly on its own project
  const ordered = contact.allProjects
    ? [state.activeRepo, ...state.repos.filter((r) => r !== state.activeRepo)]
    : [contact.repo];
  let out = '';
  for (const repo of ordered) {
    const remaining = maxChars - out.length;
    if (remaining < 400) break;
    const budget = ordered.length === 1
      ? remaining
      : (repo === state.activeRepo ? Math.min(remaining, Math.floor(maxChars * 0.65)) : Math.min(remaining, 3500));
    const section = compileArtifactsForRepo(repo, budget);
    if (section) out += (out ? '\n\n' : '') + section;
  }
  return out.trim();
}

function renderArtifacts() {
  els.artifactsWorkspaceLabel.textContent = state.activeRepo;
  if (!state.artifacts.length) {
    els.artifactList.innerHTML = `<div style="padding:12px 4px;font-size:13px;color:var(--muted);">No context artifacts yet for this workspace. Upload a file or create a note above.</div>`;
    return;
  }

  els.artifactList.innerHTML = state.artifacts.map((a) => {
    const kb = (new Blob([a.content || '']).size / 1024).toFixed(1);
    return `
      <div class="artifact-item">
        <div class="artifact-item-left">
          <input type="checkbox" class="artifact-toggle" data-aid="${escapeHtml(a.id)}" ${a.enabled ? 'checked' : ''} aria-label="Toggle ${escapeHtml(a.name)}" />
          <div class="artifact-info">
            <div class="artifact-name">${escapeHtml(a.name)}</div>
            <div class="artifact-meta">${kb} KB · ${a.enabled ? 'Included in prompts' : 'Paused'}</div>
          </div>
        </div>
        <div class="artifact-item-actions">
          <button type="button" class="icon-btn small edit-artifact-btn" data-aid="${escapeHtml(a.id)}" title="Edit">${ICONS.edit}</button>
          <button type="button" class="icon-btn small del-artifact-btn" data-aid="${escapeHtml(a.id)}" title="Delete">${ICONS.trash}</button>
        </div>
      </div>
    `;
  }).join('');

  els.artifactList.querySelectorAll('.artifact-toggle').forEach((cb) => {
    cb.addEventListener('change', () => {
      const item = state.artifacts.find((x) => x.id === cb.dataset.aid);
      if (item) {
        item.enabled = cb.checked;
        saveArtifacts();
      }
    });
  });

  els.artifactList.querySelectorAll('.edit-artifact-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = state.artifacts.find((x) => x.id === btn.dataset.aid);
      if (!item) return;
      state.editingArtifactId = item.id;
      els.artifactNameInput.value = item.name;
      els.artifactContentInput.value = item.content;
      els.artifactEditor.classList.remove('hidden');
      els.artifactContentInput.focus();
    });
  });

  els.artifactList.querySelectorAll('.del-artifact-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.artifacts = state.artifacts.filter((x) => x.id !== btn.dataset.aid);
      saveArtifacts();
    });
  });
}

function openArtifactsModal() {
  els.artifactEditor.classList.add('hidden');
  state.editingArtifactId = null;
  renderArtifacts();
  openAnimatedModal(els.artifactsModal, { onClose: closeArtifactsModal });
}

function closeArtifactsModal() {
  closeAnimatedModal(els.artifactsModal);
}

// ---------- Mode & UI Helpers ----------

function isDirectMode() {
  return state.mode === 'ask' || state.mode === 'plan';
}

function hasDirectLlmConfigured(modelId = state.model) {
  const m = normalizeAntigravityModelId(modelId);
  if (isCloudGatewayModel(m)) {
    return Boolean(String(state.gwSession || '').trim());
  }
  if (isAntigravityBridgeProvider(m)) {
    return Boolean(state.agBridgeUrl && state.agBridgeToken);
  }
  if (isLocalOllamaProvider(m)) {
    return !isMobileDevice();
  }
  if (isCiRunnerModel(m)) {
    return false;
  }
  return Boolean(String(state.fastKey || '').trim());
}

function selectUnifiedModel(modelId) {
  const norm = normalizeAntigravityModelId(modelId || 'cf/gemma-4-26b');
  state.model = norm;
  state.fastProvider = norm;
  localStorage.setItem(STORAGE_KEYS.model, norm);
  localStorage.setItem(STORAGE_KEYS.fastProvider, norm);
  if (els.modelSelect && [...els.modelSelect.options].some((o) => o.value === norm)) {
    els.modelSelect.value = norm;
  }
  if (els.fastModelSelect && [...els.fastModelSelect.options].some((o) => o.value === norm)) {
    els.fastModelSelect.value = norm;
  }
  if (els.fastProviderSelect && [...els.fastProviderSelect.options].some((o) => o.value === norm)) {
    els.fastProviderSelect.value = norm;
  }
}

function activeComposerModelId() {
  return normalizeAntigravityModelId(state.model || state.fastProvider || 'cf/gemma-4-26b');
}

function setThinkingEffort(nextEffort, { announce = false } = {}) {
  const clean = ['low', 'medium', 'high', 'xhigh'].includes(String(nextEffort || '').toLowerCase())
    ? String(nextEffort).toLowerCase()
    : 'medium';
  state.thinkingEffort = clean;
  localStorage.setItem(STORAGE_KEYS.thinkingEffort, clean);
  updateEffortUi();
  updateQuotaBarUi();
  if (announce) {
    showGaeoToast(`Thinking · ${effortFullLabel(clean)}`, 'Applied to all models across Ask, Plan, and Agent.');
  }
}

function updateEffortUi() {
  const activeModel = activeComposerModelId();
  const effective = resolveEffortForModel(activeModel, state.thinkingEffort);

  if (els.effortPill) {
    els.effortPill.classList.remove('hidden');
  }
  if (els.effortSelect) {
    els.effortSelect.querySelectorAll('option').forEach((opt) => {
      opt.disabled = false;
      opt.hidden = false;
    });
    els.effortSelect.value = effective;
  }
  if (els.settingsEffortChip) {
    els.settingsEffortChip.textContent = effortFullLabel(state.thinkingEffort);
  }
  if (els.settingsEffortSwitch) {
    els.settingsEffortSwitch.querySelectorAll('.effort-opt-btn').forEach((btn) => {
      const active = btn.dataset.effortChoice === state.thinkingEffort;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
}

function updateModeUi() {
  const isAsk = state.mode === 'ask';
  const isPlan = state.mode === 'plan';
  const isAgent = state.mode === 'agent';
  const contact = activeContactInfo();
  const activeModelId = activeComposerModelId();
  const isLocal = isLocalOllamaProvider(activeModelId);

  els.modeAskBtn.classList.toggle('active', isAsk);
  els.modePlanBtn.classList.toggle('active', isPlan);
  els.modeAgentBtn.classList.toggle('active', isAgent);

  // Unified single model picker across ALL modes (Ask, Plan, Agent)
  els.cloudModelPill.classList.remove('hidden');
  if (els.fastModelPill) {
    els.fastModelPill.classList.add('hidden');
  }
  if (els.modelSelect) {
    if ([...els.modelSelect.options].some((o) => o.value === activeModelId)) {
      els.modelSelect.value = activeModelId;
    }
  }
  if (els.fastModelSelect) {
    if ([...els.fastModelSelect.options].some((o) => o.value === activeModelId)) {
      els.fastModelSelect.value = activeModelId;
    }
  }
  if (els.fastProviderSelect) {
    if ([...els.fastProviderSelect.options].some((o) => o.value === activeModelId)) {
      els.fastProviderSelect.value = activeModelId;
    }
  }

  const selfDev = isSelfDevMode();
  document.body.classList.toggle('self-dev-mode', selfDev);

  els.emptyHeading.textContent = selfDev ? 'GAEO App · Self-Dev' : contact.name;
  els.emptySubtext.innerHTML = selfDev
    ? 'Modifying the <strong>GAEO App itself</strong> (<code>ai-dev-console</code>) — isolated from your other repos and projects.'
    : (contact.allProjects
      ? 'Your personal assistant across every project &amp; floor. <strong>Ask</strong> for quick answers, <strong>Plan</strong> before building, or use <strong>Agent</strong> to execute.'
      : `Dedicated manager for <strong>${escapeHtml(projectDisplayName(contact.repo))}</strong>. <strong>Ask</strong> questions, <strong>Plan</strong> tasks, or switch to <strong>Agent</strong> to edit code and open Pull Requests.`);

  // Keep the current open chat intact — never reset activeThread when toggling Ask / Plan / Agent
  state.fastMessages = loadJson(fastChatStorageKey(), []);
  const modeLabel = isPlan ? 'Plan' : (isAsk ? 'Ask' : 'Agent');
  const eff = resolveEffortForModel(activeModelId);
  const effSuffix = eff ? ` · ${effortShortLabel(eff)}` : '';
  const niceModelName =
    MODEL_LABELS[activeModelId] ||
    MODEL_LABELS[`gemini/${GEMINI_PROVIDER_MODELS[activeModelId]}`] ||
    MODEL_LABELS[`groq/${GROQ_PROVIDER_MODELS[activeModelId]}`] ||
    MODEL_LABELS[`ollama/${OLLAMA_PROVIDER_MODELS[activeModelId]}`] ||
    activeModelId;
  const engineLabel = (!navigator.onLine && !isLocal && (isAsk || isPlan))
    ? 'Offline Local Assistant'
    : `${niceModelName}${effSuffix}`;

  if (state.activeThread) {
    els.chatTitle.textContent = state.activeThread.title;
    els.chatSubtitle.textContent = `${state.activeRepo.split('/')[1] || state.activeRepo} · #${state.activeThread.number} · ${modeLabel}`;
  } else {
    els.chatTitle.textContent = `${contact.name} · ${modeLabel}`;
    els.chatSubtitle.textContent = `${contact.subtitle} · ${engineLabel}`;
  }

  updateEffortUi();
  updateScheduleButton();
  updateQuotaBarUi();
  updateWebSearchBtnUi();
  renderThreads();
  renderMessages();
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
        ? `Offline — ${count} queued message(s) waiting to send.`
        : 'Offline — reading cached threads and artifacts. New messages will queue.';
      els.flushOutboxBtn.classList.add('hidden');
    } else {
      els.outboxText.textContent = `Back online — ${count} queued message(s) ready.`;
      els.flushOutboxBtn.classList.remove('hidden');
    }
  } else {
    els.outboxBanner.classList.add('hidden');
  }
}

function updatePlaceholder() {
  const contact = activeContactInfo();
  const shortTarget = contact.allProjects ? 'GAEO' : projectDisplayName(contact.repo);
  if (state.mode === 'ask') {
    els.promptInput.placeholder = `Ask ${shortTarget}...`;
  } else if (state.mode === 'plan') {
    els.promptInput.placeholder = `Plan ${shortTarget}...`;
  } else {
    els.promptInput.placeholder = `Instruct ${shortTarget}...`;
  }
}

function applyDirectLineCollapse(animate = false) {
  if (!els.leaderList) return;
  syncAnimatedCollapse(els.leaderList, state.directLineCollapsed, { immediate: !animate });
  if (els.toggleDirectLineBtn) {
    els.toggleDirectLineBtn.classList.toggle('collapsed', state.directLineCollapsed);
    els.toggleDirectLineBtn.setAttribute('aria-expanded', String(!state.directLineCollapsed));
  }
}

function getOrderedLeaders() {
  const base = [
    {
      id: 'gaeo',
      name: 'GAEO',
      role: 'Personal Assistant · All Floors',
      isManager: false
    },
    ...state.repos
      .filter((repo) => !isSelfDevRepo(repo))
      .map((repo) => ({
        id: `manager:${repo}`,
        name: `${projectDisplayName(repo)} Manager`,
        role: `Floor Boss · ${repo.split('/')[1] || repo}`,
        repo,
        isManager: true
      }))
  ];
  const order = Array.isArray(state.directLineOrder) ? state.directLineOrder : [];
  if (!order.length) return base;
  const idxMap = new Map(order.map((id, i) => [id, i]));
  return [...base].sort((a, b) => {
    const ia = idxMap.has(a.id) ? idxMap.get(a.id) : 9999;
    const ib = idxMap.has(b.id) ? idxMap.get(b.id) : 9999;
    return ia - ib;
  });
}

function switchDirectContact(next) {
  savePromptDraft();
  state.activeContact = next;
  localStorage.setItem(STORAGE_KEYS.activeContact, next);
  if (next.startsWith('manager:')) {
    const targetRepo = next.replace(/^manager:/, '');
    if (targetRepo && targetRepo !== state.activeRepo) {
      state.activeRepo = targetRepo;
      localStorage.setItem(STORAGE_KEYS.activeRepo, targetRepo);
      state.threads = [];
    }
  }
  renderRepoSelect();
  updatePreviewButton();
  loadArtifacts();
  pullSyncedArtifacts();
  startNewChat({ skipSaveDraft: true });
  loadThreads();
}

function moveDirectLine(id, delta) {
  const ordered = getOrderedLeaders().map((l) => l.id);
  const idx = ordered.indexOf(id);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return;
  [ordered[idx], ordered[nextIdx]] = [ordered[nextIdx], ordered[idx]];
  state.directLineOrder = ordered;
  saveJson('devconsole_direct_order', ordered);
  renderRepoSelect();
}

function renderRepoSelect() {
  if (!state.repos.length) state.repos = [...DEFAULT_REPOS];
  if (!state.repos.includes(state.activeRepo)) state.activeRepo = state.repos[0];

  // Validate activeContact still matches gaeo, self-dev, or one of the configured repos
  if (state.activeContact !== 'gaeo' && !isSelfDevMode()) {
    const r = state.activeContact.replace(/^manager:/, '');
    if (!state.repos.includes(r)) state.activeContact = 'gaeo';
  }

  const leaders = getOrderedLeaders();
  const selfDevActive = isSelfDevMode();

  els.leaderList.innerHTML = leaders.map((l, idx) => {
    const active = state.activeContact === l.id ? 'active' : '';
    const cls = l.isManager ? 'manager-item' : 'gaeo-item';
    const selfDevBtnHtml = l.id === 'gaeo' && !state.reorderDirectMode ? `
      <button type="button" class="self-dev-btn ${selfDevActive ? 'active' : ''}" data-self-dev="1" title="Modify GAEO App itself (Self-Dev)" aria-label="Open GAEO App Self-Dev mode">
        ${ICONS.selfDev}
        <span class="self-dev-tag">DEV</span>
      </button>
    ` : '';
    const reorderHtml = state.reorderDirectMode ? `
      <div class="reorder-controls">
        <button type="button" class="reorder-btn" data-move-leader="${escapeHtml(l.id)}" data-delta="-1" ${idx === 0 ? 'disabled' : ''} title="Move up">${ICONS.up}</button>
        <button type="button" class="reorder-btn" data-move-leader="${escapeHtml(l.id)}" data-delta="1" ${idx === leaders.length - 1 ? 'disabled' : ''} title="Move down">${ICONS.down}</button>
      </div>
    ` : '';
    return `
      <div class="thread-item-row">
        <button type="button" class="leader-item ${cls} ${active}" data-contact="${escapeHtml(l.id)}">
          <div class="leader-avatar">${l.isManager ? ICONS.manager : ICONS.gaeo}</div>
          <div class="leader-info">
            <div class="leader-name">${escapeHtml(l.name)}</div>
            <div class="leader-role">${escapeHtml(l.role)}</div>
          </div>
        </button>
        ${selfDevBtnHtml}
        ${reorderHtml}
      </div>
    `;
  }).join('');

  applyDirectLineCollapse();
  els.reorderDirectLineBtn?.classList.toggle('active', state.reorderDirectMode);

  els.leaderList.querySelectorAll('.leader-item').forEach((btn) => {
    btn.addEventListener('click', () => switchDirectContact(btn.dataset.contact));
  });

  els.leaderList.querySelectorAll('[data-self-dev]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      switchDirectContact(`manager:${SELF_DEV_REPO}`);
    });
  });

  els.leaderList.querySelectorAll('[data-move-leader]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      moveDirectLine(btn.dataset.moveLeader, Number(btn.dataset.delta));
    });
  });
}

function threadKey(issue) {
  return `${issue._repo || state.activeRepo}#${issue.number}`;
}

function detectThreadLineLabel(issue, repo) {
  const body = String(issue.body || '');
  const m = body.match(/\[role:(gaeo|manager)\]/i);
  if (m && m[1].toLowerCase() === 'gaeo') return 'GAEO';
  if (m && m[1].toLowerCase() === 'manager') return `${projectDisplayName(repo)} Manager`;
  return `${projectDisplayName(repo)} Manager`;
}

function getOrderedThreads() {
  const order = Array.isArray(state.chatOrder) ? state.chatOrder : [];
  if (!order.length) return state.threads;
  const idxMap = new Map(order.map((k, i) => [k, i]));
  return [...state.threads].sort((a, b) => {
    const ka = threadKey(a);
    const kb = threadKey(b);
    const hasA = idxMap.has(ka);
    const hasB = idxMap.has(kb);
    if (hasA && hasB) return idxMap.get(ka) - idxMap.get(kb);
    if (hasA) return -1;
    if (hasB) return 1;
    return new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
  });
}

function moveChatOrder(key, delta) {
  const ordered = getOrderedThreads().map((t) => threadKey(t));
  const idx = ordered.indexOf(key);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return;
  [ordered[idx], ordered[nextIdx]] = [ordered[nextIdx], ordered[idx]];
  state.chatOrder = ordered;
  saveJson('devconsole_chat_order', ordered);
  renderThreads();
}

function applyChatsCollapse(animate = false) {
  if (!els.threadList) return;
  syncAnimatedCollapse(els.threadList, state.chatsCollapsed, { immediate: !animate });
  if (els.toggleChatsBtn) {
    els.toggleChatsBtn.classList.toggle('collapsed', state.chatsCollapsed);
    els.toggleChatsBtn.setAttribute('aria-expanded', String(!state.chatsCollapsed));
  }
}

function renderThreads() {
  els.reorderChatsBtn?.classList.toggle('active', state.reorderChatsMode);
  applyChatsCollapse();
  const list = getOrderedThreads();
  if (!list.length) {
    els.threadList.innerHTML = `<div style="padding:12px 6px;font-size:12.5px;color:var(--muted);">No chats yet. Start a new chat above.</div>`;
    return;
  }

  const MAX_RECENT_CHATS = 5;
  const hasMore = list.length > MAX_RECENT_CHATS;
  const visibleList = (state.chatsExpanded || state.reorderChatsMode) ? list : list.slice(0, MAX_RECENT_CHATS);

  const showLineBadge = isGaeoContact();
  const itemsHtml = visibleList
    .map((issue, idx) => {
      const repo = issue._repo || state.activeRepo;
      const tKey = threadKey(issue);
      const active = state.activeThread?.number === issue.number && (state.activeThread?._repo || state.activeRepo) === repo ? 'active' : '';
      const hasAuto = (issue.labels || []).some((l) => (l.name || l) === 'ai-todo');
      const time = formatShortTime(issue.updated_at);
      const lineLabel = issue._lineLabel || detectThreadLineLabel(issue, repo);
      const reorderHtml = state.reorderChatsMode ? `
        <div class="reorder-controls">
          <button type="button" class="reorder-btn" data-move-chat="${escapeHtml(tKey)}" data-delta="-1" ${idx === 0 ? 'disabled' : ''} title="Move up">${ICONS.up}</button>
          <button type="button" class="reorder-btn" data-move-chat="${escapeHtml(tKey)}" data-delta="1" ${idx === visibleList.length - 1 ? 'disabled' : ''} title="Move down">${ICONS.down}</button>
        </div>
      ` : '';
      return `
        <div class="thread-item-row">
          <button class="thread-item ${active}" data-issue="${issue.number}" data-repo="${escapeHtml(repo)}">
            <div class="thread-title">${escapeHtml(issue.title)}</div>
            <div class="thread-meta">
              ${showLineBadge ? `<span class="thread-line-pill">${escapeHtml(lineLabel)}</span>` : ''}
              <span>#${issue.number}</span>
              <span>·</span>
              <span>${time}</span>
              ${hasAuto ? '<span class="tag-auto">8 AM</span>' : ''}
            </div>
          </button>
          ${reorderHtml}
        </div>
      `;
    })
    .join('');

  const moreBtnHtml = (hasMore && !state.reorderChatsMode)
    ? `<button type="button" id="toggleShowMoreChatsBtn" class="show-more-chats-btn">${state.chatsExpanded ? 'Show recent (5)' : `Show all (${list.length})`}</button>`
    : '';

  els.threadList.innerHTML = itemsHtml + moreBtnHtml;

  els.threadList.querySelector('#toggleShowMoreChatsBtn')?.addEventListener('click', () => {
    state.chatsExpanded = !state.chatsExpanded;
    renderThreads();
  });

  els.threadList.querySelectorAll('.thread-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const num = Number(btn.dataset.issue);
      const repo = btn.dataset.repo || state.activeRepo;
      const found = state.threads.find((t) => t.number === num && (t._repo || state.activeRepo) === repo);
      if (found) {
        selectThread(found);
        closeDrawer();
      }
    });
  });

  els.threadList.querySelectorAll('[data-move-chat]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      moveChatOrder(btn.dataset.moveChat, Number(btn.dataset.delta));
    });
  });
}

function formatShortTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

async function loadThreads() {
  const reposToLoad = isGaeoContact() ? [...state.repos] : [state.activeRepo];

  // Hydrate immediately from local cache (also works 100% offline)
  const cachedCombined = [];
  for (const repo of reposToLoad) {
    const cacheKey = STORAGE_KEYS.cachePrefix + 'threads_' + repo;
    const cached = loadJson(cacheKey, []);
    for (const it of cached) {
      cachedCombined.push({ ...it, _repo: repo, _lineLabel: detectThreadLineLabel(it, repo) });
    }
  }
  if (cachedCombined.length) {
    cachedCombined.sort((a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime());
    state.threads = cachedCombined;
    renderThreads();
  } else {
    state.threads = [];
    renderThreads();
  }

  if (!navigator.onLine) return;
  try {
    const results = await Promise.all(
      reposToLoad.map(async (repo) => {
        try {
          const items = await ghFetch(`/repos/${repo}/issues?state=open&per_page=25&sort=updated`);
          const clean = items.filter((it) => !it.pull_request);
          saveJson(STORAGE_KEYS.cachePrefix + 'threads_' + repo, clean);
          return clean.map((it) => ({ ...it, _repo: repo, _lineLabel: detectThreadLineLabel(it, repo) }));
        } catch {
          return loadJson(STORAGE_KEYS.cachePrefix + 'threads_' + repo, []).map((it) => ({
            ...it,
            _repo: repo,
            _lineLabel: detectThreadLineLabel(it, repo)
          }));
        }
      })
    );
    const merged = results.flat().sort((a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime());
    state.threads = merged;
    renderThreads();
  } catch (err) {
    console.warn('Failed to load threads:', err);
  }
}

async function selectThread(issue) {
  savePromptDraft();
  const targetRepo = issue._repo || state.activeRepo;
  if (targetRepo && targetRepo !== state.activeRepo) {
    state.activeRepo = targetRepo;
    localStorage.setItem(STORAGE_KEYS.activeRepo, targetRepo);
    loadArtifacts();
    updatePreviewButton();
  }
  state.activeThread = issue;
  state.fastMessages = loadJson(fastChatStorageKey(), []);
  updateModeUi();
  updatePlaceholder();
  restorePromptDraft();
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
  els.scheduleToggleText.textContent = hasAuto ? '8 AM: ON' : '8 AM';
}

function agyConvStorageKey() {
  const contact = activeContactInfo();
  const threadPart = state.activeThread ? `t_${state.activeThread.number}` : 'draft';
  return `${STORAGE_KEYS.agyConvPrefix}${contact.id}_${threadPart}`;
}

function startNewChat({ skipSaveDraft = false } = {}) {
  if (!skipSaveDraft) savePromptDraft();
  state.activeThread = null;
  state.messages = [];
  state.fastMessages = [];
  saveJson(fastChatStorageKey(), []);
  try { localStorage.removeItem(agyConvStorageKey()); } catch { /* ignore */ }
  updateModeUi();
  updatePlaceholder();
  restorePromptDraft();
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

function getUnifiedMessages() {
  const pendingForThread = state.outbox.filter(
    (q) => q.repo === state.activeRepo && q.issueNumber === (state.activeThread?.number ?? null)
  );
  const queuedMsgs = pendingForThread.map((q) => ({
    id: q.id,
    role: 'user',
    body: `[role:${q.role || 'gaeo'}] [model:${q.model}] ${q.text}`,
    created_at: q.created_at,
    queued: true
  }));
  const combined = [
    ...(state.activeThread ? state.messages : []),
    ...state.fastMessages,
    ...queuedMsgs
  ];
  return combined.sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());
}

function copyEntireChat() {
  const all = getUnifiedMessages();
  if (!all.length) return;
  const transcript = all.map((m) => {
    const sender = m.role === 'assistant' ? (m.senderRole || extractRoleFromText(m.body) || 'GAEO') : 'You';
    return `${sender}:\n${stripInternalTags(m.body)}`;
  }).join('\n\n---\n\n');
  navigator.clipboard?.writeText(transcript).then(() => {
    if (!els.copyChatBtn) return;
    const prev = els.copyChatBtn.innerHTML;
    els.copyChatBtn.innerHTML = ICONS.check;
    els.copyChatBtn.classList.add('active');
    setTimeout(() => {
      els.copyChatBtn.innerHTML = prev;
      els.copyChatBtn.classList.remove('active');
    }, 1500);
  }).catch(() => { });
}

function editLatestUserPrompt(msgId, cleanText) {
  if (state.isGenerating) stopOngoingPrompt();
  els.promptInput.value = cleanText || '';
  resizePromptInput();
  savePromptDraft();

  // If this message came from fastMessages (Ask/Plan), trim it and any trailing assistant reply so re-sending replaces it cleanly
  const fIdx = state.fastMessages.findIndex((x) => String(x.id) === String(msgId));
  if (fIdx !== -1) {
    state.fastMessages = state.fastMessages.slice(0, fIdx);
    saveJson(fastChatStorageKey(), state.fastMessages);
    renderMessages();
  }
  els.promptInput.focus();
}

let activeRevealRaf = null;

function stopTypingReveal() {
  if (activeRevealRaf) {
    cancelAnimationFrame(activeRevealRaf);
    activeRevealRaf = null;
  }
}

function animateMessageReveal(msgId, fullCleanText) {
  stopTypingReveal();
  const article = els.messagesList.querySelector(`article[data-msg-id="${CSS.escape(String(msgId))}"]`);
  if (!article) return;
  const mdBox = article.querySelector('.msg-md-content');
  if (!mdBox) return;

  // Scroll gently so the START of the new assistant reply is right in view (never slam to the bottom!)
  requestAnimationFrame(() => {
    article.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const tokens = String(fullCleanText || '').split(/(\s+)/);
  if (tokens.length <= 8) return;

  // Reveal smoothly over ~0.9s–2.2s depending on length
  const step = Math.max(2, Math.ceil(tokens.length / 75));
  let cursor = 0;

  const tick = () => {
    cursor = Math.min(tokens.length, cursor + step);
    const partial = tokens.slice(0, cursor).join('');
    if (cursor < tokens.length) {
      mdBox.innerHTML = renderMarkdown(partial) + '<span class="typing-caret" aria-hidden="true"></span>';
      activeRevealRaf = requestAnimationFrame(tick);
    } else {
      activeRevealRaf = null;
      mdBox.innerHTML = renderMarkdown(fullCleanText);
      mdBox.querySelectorAll('.copy-code-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(decodeURIComponent(btn.dataset.copy));
            btn.innerHTML = `${ICONS.check}<span>Copied</span>`;
            setTimeout(() => { btn.innerHTML = `${ICONS.copy}<span>Copy</span>`; }, 1500);
          } catch { /* noop */ }
        });
      });
    }
  };

  mdBox.innerHTML = '<span class="typing-caret" aria-hidden="true"></span>';
  activeRevealRaf = requestAnimationFrame(tick);
}

function renderMessages(opts = {}) {
  const all = getUnifiedMessages();
  gaeoBuddy.setChatActive(all.length > 0);
  els.copyChatBtn?.classList.toggle('hidden', all.length === 0);

  if (!all.length) {
    els.emptyState.classList.remove('hidden');
    els.messagesList.innerHTML = '';
    return;
  }

  let lastUserIdx = -1;
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i].role === 'user') { lastUserIdx = i; break; }
  }

  els.emptyState.classList.add('hidden');
  els.messagesList.innerHTML = all.map((m, idx) => {
    const modelId = m.model || extractModelFromText(m.body);
    const modelLabel = modelId ? (MODEL_LABELS[modelId] || modelId.replace('opencode/', '')) : '';
    const roleLabel = m.senderRole || extractRoleFromText(m.body);
    const clean = stripInternalTags(m.body);
    const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const prRefs = m.role === 'assistant' ? extractPrRefs(m.body, state.activeRepo) : [];
    const prPlaceholders = prRefs
      .map((ref) => `<div class="pr-card" data-pr-repo="${escapeHtml(ref.repo)}" data-pr="${ref.number}">Loading Pull Request #${ref.number}...</div>`)
      .join('');
    const previewUrls = m.role === 'assistant' ? extractPreviewUrls(m.body) : [];
    const previewCards = previewUrls
      .map((u) => `
        <div class="preview-card">
          <div class="preview-card-top"><span>Live Desktop Preview Ready</span></div>
          <div class="preview-card-url">${escapeHtml(u)}</div>
          <div class="preview-card-actions">
            <button type="button" class="primary-btn compact open-live-preview-btn" data-preview-url="${escapeHtml(u)}">Desktop Preview</button>
            <a class="secondary-btn compact" href="${escapeHtml(u)}" target="_blank" rel="noopener"><span>Open Tab</span>${ICONS.external}</a>
          </div>
        </div>
      `)
      .join('');
    const repoActions = m.role === 'assistant' ? extractCreateRepoActions(m.body) : [];
    const repoActionCards = repoActions
      .map((ra) => `
        <div class="repo-action-card">
          <div class="repo-action-top">
            <span>New Repo: ${escapeHtml(ra.name)}</span>
            <span class="model-chip">${ra.isPrivate ? 'Private' : 'Public'}</span>
          </div>
          ${ra.description ? `<div class="repo-action-meta">${escapeHtml(ra.description)}</div>` : ''}
          <div class="repo-action-actions">
            <button type="button" class="primary-btn compact confirm-create-repo-btn" data-repo-payload="${encodeURIComponent(JSON.stringify(ra))}">Create Repo &amp; Start</button>
            <button type="button" class="secondary-btn compact edit-create-repo-btn" data-repo-payload="${encodeURIComponent(JSON.stringify(ra))}">Customize</button>
          </div>
        </div>
      `)
      .join('');

    const toolLogHtml = Array.isArray(m.toolLog) && m.toolLog.length
      ? `<details class="tool-log-card"${m.toolLog.some((t) => !t.ok) ? ' open' : ''}>
          <summary class="tool-log-summary">
            <span class="tool-log-title">${ICONS.zap}<span>Executed ${m.toolLog.length} autonomous action${m.toolLog.length === 1 ? '' : 's'}</span></span>
            <span class="tool-log-count">${m.toolLog.filter((t) => t.ok).length}/${m.toolLog.length} OK</span>
          </summary>
          <div class="tool-log-list">
            ${m.toolLog.map((t) => `
              <div class="tool-log-item ${t.ok ? 'ok' : 'err'}">
                <span class="tool-log-icon">${t.ok ? ICONS.check : ICONS.close}</span>
                <span class="tool-log-text">${escapeHtml(t.summary || t.tool)}</span>
                ${t.url ? `<a class="tool-log-link" href="${escapeHtml(t.url)}" target="_blank" rel="noopener"><span>Open</span>${ICONS.external}</a>` : ''}
              </div>
            `).join('')}
          </div>
        </details>`
      : '';

    const senderName = m.role === 'assistant' ? (roleLabel || 'GAEO') : 'You';
    const showRunPlan = m.role === 'assistant' && m.isPlan;
    const isLatestUser = idx === lastUserIdx;
    const attHtml = Array.isArray(m.attachments) && m.attachments.length
      ? `<div class="msg-attachments">${m.attachments.map((att) => `
          <div class="msg-att-card">
            ${att.mediaDataUrl ? `<img src="${escapeHtml(att.mediaDataUrl)}" alt="${escapeHtml(att.name)}" />` : ''}
            <span class="msg-att-label">${escapeHtml(att.name)}</span>
          </div>
        `).join('')}</div>`
      : '';

    return `
      <article class="msg ${m.role} ${m.queued ? 'queued' : ''}" data-msg-id="${escapeHtml(m.id)}">
        <div class="msg-meta">
          <div class="msg-meta-left">
            <span class="msg-sender" title="${escapeHtml(senderName)}">${escapeHtml(senderName)}</span>
            ${m.isPlan ? '<span class="model-chip mode-pill">Plan</span>' : ''}
            ${m.isAsk ? '<span class="model-chip mode-pill">Ask</span>' : ''}
            ${m.isAutonomous ? '<span class="model-chip mode-pill">Autonomous</span>' : ''}
            ${modelLabel ? `<span class="model-chip" title="${escapeHtml(modelLabel)}">${escapeHtml(modelLabel)}</span>` : ''}
          </div>
          <div class="msg-meta-right">
            <span class="msg-time">${m.queued ? 'Queued' : timeStr}</span>
            <span class="msg-actions">
              <button type="button" class="msg-act-btn copy-msg-btn" data-copy-msg="${encodeURIComponent(clean)}" title="Copy message">${ICONS.copy}</button>
              ${isLatestUser ? `<button type="button" class="msg-act-btn edit-latest-btn" data-edit-id="${escapeHtml(m.id)}" data-edit-text="${encodeURIComponent(clean)}" title="Edit & resend">${ICONS.edit}</button>` : ''}
            </span>
          </div>
        </div>
        <div class="msg-bubble">
          ${attHtml}
          ${toolLogHtml}
          <div class="msg-md-content">${renderMarkdown(clean)}</div>
          ${prPlaceholders}
          ${previewCards}
          ${repoActionCards}
          ${showRunPlan ? `<div class="plan-action-bar"><button type="button" class="primary-btn compact run-plan-btn" data-plan-text="${encodeURIComponent(clean)}">Execute in Agent</button></div>` : ''}
          ${m.queued ? `<div class="queued-actions"><button type="button" class="remove-queued-btn" data-qid="${escapeHtml(m.id)}">Remove</button></div>` : ''}
        </div>
      </article>
    `;
  }).join('');

  els.messagesList.querySelectorAll('.copy-msg-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(decodeURIComponent(btn.dataset.copyMsg));
        btn.innerHTML = ICONS.check;
        btn.classList.add('copied');
        setTimeout(() => {
          btn.innerHTML = ICONS.copy;
          btn.classList.remove('copied');
        }, 1400);
      } catch { /* noop */ }
    });
  });

  els.messagesList.querySelectorAll('.edit-latest-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      editLatestUserPrompt(btn.dataset.editId, decodeURIComponent(btn.dataset.editText));
    });
  });

  els.messagesList.querySelectorAll('.run-plan-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const planText = decodeURIComponent(btn.dataset.planText);
      state.mode = 'agent';
      localStorage.setItem(STORAGE_KEYS.mode, 'agent');
      updateModeUi();
      updatePlaceholder();
      await sendPrompt(`Execute the following approved plan step by step and open a Pull Request:\n\n${planText}`, { forceAgent: true });
    });
  });

  els.messagesList.querySelectorAll('.confirm-create-repo-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ra = JSON.parse(decodeURIComponent(btn.dataset.repoPayload));
      btn.disabled = true;
      btn.textContent = 'Creating...';
      try {
        await createNewProjectRepo({
          name: ra.name,
          description: ra.description,
          isPrivate: ra.isPrivate,
          installWorkflow: true,
          initialTask: ra.task
        });
      } catch (err) {
        alert(`Could not create repo: ${err.message}`);
        btn.disabled = false;
        btn.textContent = 'Create Repo & Start';
      }
    });
  });

  els.messagesList.querySelectorAll('.edit-create-repo-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ra = JSON.parse(decodeURIComponent(btn.dataset.repoPayload));
      openNewRepoModal(ra);
    });
  });

  els.messagesList.querySelectorAll('.copy-code-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(decodeURIComponent(btn.dataset.copy));
        btn.innerHTML = `${ICONS.check}<span>Copied</span>`;
        setTimeout(() => { btn.innerHTML = `${ICONS.copy}<span>Copy</span>`; }, 1500);
      } catch { /* noop */ }
    });
  });

  els.messagesList.querySelectorAll('.remove-queued-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.outbox = state.outbox.filter((q) => q.id !== btn.dataset.qid);
      saveJson(STORAGE_KEYS.outbox, state.outbox);
      updateNetworkUi();
      renderMessages();
    });
  });

  els.messagesList.querySelectorAll('.pr-card[data-pr]').forEach((card) => {
    hydratePrCard(card, card.dataset.prRepo, Number(card.dataset.pr));
  });

  els.messagesList.querySelectorAll('.open-live-preview-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      openPreviewModal(btn.dataset.previewUrl, `${activeContactInfo().name} · Preview`);
    });
  });

  if (opts.animateMsgId) {
    const targetMsg = all.find((x) => String(x.id) === String(opts.animateMsgId));
    if (targetMsg) {
      animateMessageReveal(targetMsg.id, stripInternalTags(targetMsg.body));
      return;
    }
  }

  // Smart scroll: if the latest message is a long assistant reply, show its top; otherwise scroll to bottom
  const lastArticle = els.messagesList.lastElementChild;
  if (lastArticle && lastArticle.classList.contains('assistant') && lastArticle.offsetHeight > els.messagesPane.clientHeight * 0.65) {
    lastArticle.scrollIntoView({ behavior: 'auto', block: 'start' });
  } else {
    els.messagesPane.scrollTop = els.messagesPane.scrollHeight;
  }
}

async function hydratePrCard(card, repo, prNumber) {
  if (!navigator.onLine) {
    card.innerHTML = `<div class="pr-title">${ICONS.pr}<span>Pull Request #${prNumber}</span></div><div style="font-size:12px;color:var(--muted);">Connect to internet to view or merge.</div>`;
    return;
  }
  try {
    const pr = await ghFetch(`/repos/${repo}/pulls/${prNumber}`);
    const status = pr.merged ? 'merged' : pr.state;
    const stats = `+${pr.additions ?? 0} / -${pr.deletions ?? 0} · ${pr.changed_files ?? 0} file(s) → ${pr.base?.ref || 'main'}`;
    card.innerHTML = `
      <div class="pr-card-top">
        <span class="pr-title">${ICONS.pr}<span>#${pr.number}: ${escapeHtml(pr.title)}</span></span>
        <span class="pr-state ${status}">${status}</span>
      </div>
      <div style="font-size:12px;color:var(--muted);">${escapeHtml(stats)}</div>
      <div class="pr-actions">
        <a class="secondary-btn compact" href="${pr.html_url}" target="_blank" rel="noopener"><span>View PR</span>${ICONS.external}</a>
        ${status === 'open' && state.token ? `<button type="button" class="primary-btn compact merge-pr-btn">Merge PR</button>` : ''}
      </div>
    `;
    const mergeBtn = card.querySelector('.merge-pr-btn');
    if (mergeBtn) {
      mergeBtn.addEventListener('click', async () => {
        if (!confirm(`Merge Pull Request #${pr.number} into ${pr.base?.ref || 'main'}?`)) return;
        mergeBtn.disabled = true;
        mergeBtn.textContent = 'Merging...';
        try {
          await ghFetch(`/repos/${repo}/pulls/${pr.number}/merge`, {
            method: 'PUT',
            body: JSON.stringify({ merge_method: 'squash' })
          });
          await hydratePrCard(card, repo, pr.number);
        } catch (err) {
          alert(`Merge failed: ${err.message}`);
          mergeBtn.disabled = false;
          mergeBtn.textContent = 'Merge PR';
        }
      });
    }
  } catch {
    card.innerHTML = `<div class="pr-title">${ICONS.pr}<span>Pull Request #${prNumber}</span></div><a href="https://github.com/${repo}/pull/${prNumber}" target="_blank" rel="noopener">Open on GitHub</a>`;
  }
}

// ---------- Fast Direct Chat (1-4s) + Offline Ask/Plan + Prompt Queue ----------

const projectsBriefCache = new Map();
const BRIEF_TTL_MS = 5 * 60 * 1000;

async function ghFetchWithTimeout(path, ms = 2200) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await ghFetch(path, { signal: ctrl.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchProjectsBriefForContact(contact) {
  if (!navigator.onLine) return '';
  const ordered = contact.allProjects
    ? [state.activeRepo, ...state.repos.filter((r) => r !== state.activeRepo)].slice(0, 3)
    : [contact.repo];
  const now = Date.now();
  const briefs = await Promise.all(ordered.map(async (repo) => {
    const label = contact.allProjects
      ? (repo === state.activeRepo ? `${projectDisplayName(repo)} (${repo} — active floor)` : `${projectDisplayName(repo)} (${repo})`)
      : `${projectDisplayName(repo)} (${repo})`;
    const cached = projectsBriefCache.get(repo);
    if (cached && now - cached.ts < BRIEF_TTL_MS) {
      return `Project: ${label}\n${cached.body}`;
    }
    try {
      const [readmeRes, treeRes] = await Promise.all([
        ghFetchWithTimeout(`/repos/${repo}/readme`, 2200),
        ghFetchWithTimeout(`/repos/${repo}/contents`, 2200)
      ]);
      const files = Array.isArray(treeRes) ? treeRes.map((f) => `${f.name}${f.type === 'dir' ? '/' : ''}`).join(', ') : '';
      let readme = '';
      if (readmeRes?.content) {
        const limit = ordered.length === 1 || repo === state.activeRepo ? 2600 : 1000;
        readme = atob(readmeRes.content.replace(/\n/g, '')).slice(0, limit);
      }
      const body = `Files: ${files}\nREADME:\n${readme}`;
      if (files || readme) projectsBriefCache.set(repo, { ts: now, body });
      return `Project: ${label}\n${body}`;
    } catch {
      return `Project: ${label}`;
    }
  }));
  return briefs.join('\n\n---\n\n');
}

let wakeLockSentinel = null;
let toastTimer = null;
const BASE_DOC_TITLE = document.title || 'GAEO';

async function acquireWakeLock() {
  if (!('wakeLock' in navigator) || wakeLockSentinel || document.hidden) return;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
  } catch { /* ignore unsupported or battery saver */ }
}

function releaseWakeLock() {
  if (wakeLockSentinel) {
    try { wakeLockSentinel.release(); } catch { /* noop */ }
    wakeLockSentinel = null;
  }
}

function hideGaeoToast() {
  if (!els.gaeoToast) return;
  clearTimeout(toastTimer);
  els.gaeoToast.classList.remove('is-open');
  clearTimeout(els.gaeoToast._hideT);
  els.gaeoToast._hideT = setTimeout(() => {
    if (!els.gaeoToast.classList.contains('is-open')) {
      els.gaeoToast.classList.add('hidden');
    }
  }, 260);
}

function showGaeoToast(title, text, onClick = null) {
  if (!els.gaeoToast) return;
  clearTimeout(els.gaeoToast._hideT);
  els.gaeoToast.innerHTML = `
    <span class="gaeo-toast-dot"></span>
    <div class="gaeo-toast-body">
      <div class="gaeo-toast-title">${escapeHtml(title)}</div>
      <div class="gaeo-toast-text">${escapeHtml(text)}</div>
    </div>
  `;
  els.gaeoToast.onclick = () => {
    hideGaeoToast();
    if (onClick) onClick();
  };
  els.gaeoToast.classList.remove('hidden');
  void els.gaeoToast.offsetWidth;
  requestAnimationFrame(() => els.gaeoToast.classList.add('is-open'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideGaeoToast, 5200);
}

function updateNotifyUi() {
  const granted = ('Notification' in window) && Notification.permission === 'granted';
  const active = state.notifyEnabled && granted;
  els.notifyBtn?.classList.toggle('active', active);
  els.notifyDot?.classList.toggle('hidden', !active);
  if (els.notifyBtn) {
    els.notifyBtn.title = active
      ? 'Background notifications ON (tap to mute)'
      : 'Enable background finish notifications';
  }
}

async function toggleNotifications() {
  if (!('Notification' in window)) {
    showGaeoToast('Notifications', 'Your browser does not support OS notifications. In-app alerts still work.');
    return;
  }
  if (state.notifyEnabled && Notification.permission === 'granted') {
    state.notifyEnabled = false;
    localStorage.setItem('devconsole_notify_enabled', '0');
    updateNotifyUi();
    showGaeoToast('Notifications Muted', 'GAEO will stay quiet when tasks finish.');
    return;
  }
  let perm = Notification.permission;
  if (perm === 'default') {
    try { perm = await Notification.requestPermission(); } catch { perm = 'denied'; }
  }
  if (perm !== 'granted') {
    state.notifyEnabled = false;
    localStorage.setItem('devconsole_notify_enabled', '0');
    updateNotifyUi();
    showGaeoToast('Permission Blocked', 'Allow notifications for GAEO in your browser/site settings.');
    return;
  }
  state.notifyEnabled = true;
  localStorage.setItem('devconsole_notify_enabled', '1');
  updateNotifyUi();
  showGaeoToast('Notifications Enabled', 'GAEO will notify you whenever a background task finishes.');
}

async function notifyTaskFinished(title, bodyText, opts = {}) {
  const cleanPreview = String(bodyText || '').replace(/\s+/g, ' ').trim().slice(0, 140) || 'Tap to view response.';
  const isBg = document.hidden;

  if (isBg) {
    document.title = `(1) ${title}`;
  }
  if (opts.alwaysToast || isBg || opts.otherChat) {
    showGaeoToast(title, cleanPreview, opts.onClick || null);
  }
  try { navigator.vibrate?.([35, 30, 55]); } catch { /* noop */ }

  if (!state.notifyEnabled || !('Notification' in window) || Notification.permission !== 'granted') return;
  if (!isBg && !opts.forceOsNotify) return;

  const notifOptions = {
    body: cleanPreview,
    icon: './icon.svg',
    badge: './icon.svg',
    tag: opts.tag || 'gaeo-task-done',
    renotify: true,
    data: { url: './index.html' }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification) {
        await reg.showNotification(title, notifOptions);
        return;
      }
    }
    new Notification(title, notifOptions);
  } catch { /* fallback ignored */ }
}

function setGenerating(active) {
  state.isGenerating = Boolean(active);
  els.stopBtn?.classList.toggle('hidden', !state.isGenerating);
  gaeoBuddy.setThinking(state.isGenerating);
  if (state.isGenerating) acquireWakeLock();
  else releaseWakeLock();
}

function stopOngoingPrompt({ keepQueue = true } = {}) {
  stopTypingReveal();
  if (state.activeAbort) {
    try { state.activeAbort.abort(); } catch { /* noop */ }
    state.activeAbort = null;
  }
  stopPolling();
  setGenerating(false);
  hideCloudStatus();
  if (!keepQueue) {
    state.promptQueue = [];
    renderPromptQueue();
  }
}

function enqueuePrompt(text, mode, attachments = []) {
  state.promptQueue.push({
    id: 'pq-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    text,
    mode,
    attachments
  });
  renderPromptQueue();
}

function renderPromptQueue() {
  if (!els.promptQueueBar) return;
  if (!state.promptQueue.length) {
    els.promptQueueBar.classList.add('hidden');
    els.promptQueueBar.innerHTML = '';
    return;
  }
  els.promptQueueBar.classList.remove('hidden');
  els.promptQueueBar.innerHTML = state.promptQueue.map((item, idx) => `
    <div class="queue-row" data-qid="${escapeHtml(item.id)}">
      <span class="queue-badge">Q${idx + 1}</span>
      <span class="queue-text" title="${escapeHtml(item.text)}">${escapeHtml(item.text)}</span>
      <div class="queue-actions">
        <button type="button" class="queue-btn" data-q-act="up" data-qid="${escapeHtml(item.id)}" ${idx === 0 ? 'disabled' : ''} title="Move up">${ICONS.up}</button>
        <button type="button" class="queue-btn" data-q-act="down" data-qid="${escapeHtml(item.id)}" ${idx === state.promptQueue.length - 1 ? 'disabled' : ''} title="Move down">${ICONS.down}</button>
        <button type="button" class="queue-btn" data-q-act="edit" data-qid="${escapeHtml(item.id)}" title="Edit queued prompt">${ICONS.edit}</button>
        <button type="button" class="queue-btn push" data-q-act="push" data-qid="${escapeHtml(item.id)}" title="Push through now">${ICONS.zap}</button>
        <button type="button" class="queue-btn" data-q-act="remove" data-qid="${escapeHtml(item.id)}" title="Remove">${ICONS.close}</button>
      </div>
    </div>
  `).join('');

  els.promptQueueBar.querySelectorAll('[data-q-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.qAct;
      const qid = btn.dataset.qid;
      const idx = state.promptQueue.findIndex((x) => x.id === qid);
      if (idx === -1) return;
      if (act === 'up' && idx > 0) {
        [state.promptQueue[idx - 1], state.promptQueue[idx]] = [state.promptQueue[idx], state.promptQueue[idx - 1]];
        renderPromptQueue();
      } else if (act === 'down' && idx < state.promptQueue.length - 1) {
        [state.promptQueue[idx + 1], state.promptQueue[idx]] = [state.promptQueue[idx], state.promptQueue[idx + 1]];
        renderPromptQueue();
      } else if (act === 'remove') {
        state.promptQueue.splice(idx, 1);
        renderPromptQueue();
      } else if (act === 'edit') {
        const item = state.promptQueue[idx];
        const edited = window.prompt('Edit queued prompt:', item.text);
        if (edited !== null && edited.trim()) {
          item.text = edited.trim();
          renderPromptQueue();
        }
      } else if (act === 'push') {
        const [item] = state.promptQueue.splice(idx, 1);
        renderPromptQueue();
        stopOngoingPrompt({ keepQueue: true });
        await sendPrompt(item.text, {
          forceAgent: item.mode === 'agent',
          overrideMode: item.mode,
          attachments: item.attachments,
          bypassQueue: true
        });
      }
    });
  });
}

async function drainPromptQueue() {
  if (state.isGenerating || !state.promptQueue.length) return;
  const next = state.promptQueue.shift();
  renderPromptQueue();
  if (!next) return;
  await sendPrompt(next.text, {
    forceAgent: next.mode === 'agent',
    overrideMode: next.mode,
    attachments: next.attachments,
    bypassQueue: true
  });
}

function runOfflineDirectReply(trimmed, isPlan, contact) {
  const reposToScan = contact.allProjects ? [...state.repos] : [contact.repo];
  const terms = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'how', 'can', 'you', 'are', 'our', 'about'].includes(w));

  const artifactHits = [];
  let totalArtifacts = 0;
  for (const repo of reposToScan) {
    const items = loadJson(STORAGE_KEYS.artifactsPrefix + repo, []);
    totalArtifacts += items.length;
    for (const a of items) {
      const hay = `${a.name || ''} ${a.folder || ''} ${a.content || ''}`.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (hay.includes(t)) score += (a.name || '').toLowerCase().includes(t) ? 3 : 1;
      }
      if (score > 0 || !terms.length) {
        artifactHits.push({ repo, artifact: a, score });
      }
    }
  }
  artifactHits.sort((a, b) => b.score - a.score);

  const threadHits = [];
  for (const repo of reposToScan) {
    const cachedThreads = loadJson(STORAGE_KEYS.cachePrefix + 'threads_' + repo, []);
    for (const th of cachedThreads) {
      const hay = `${th.title || ''} ${th.body || ''}`.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (hay.includes(t)) score += 2;
      }
      if (score > 0) threadHits.push({ repo, thread: th, score });
    }
  }
  threadHits.sort((a, b) => b.score - a.score);

  const topArts = artifactHits.slice(0, 4);
  const topThreads = threadHits.slice(0, 3);

  if (isPlan) {
    const lines = [
      `### Offline Plan Draft (${contact.name})`,
      `You are currently **offline**, so this plan is generated locally from your cached workspace data (${totalArtifacts} cached artifact(s) across ${reposToScan.length} project(s)). No repository files were edited.`,
      '',
      '### 1. Goal',
      `- ${trimmed}`,
      '',
      '### 2. Relevant Cached Artifacts'
    ];
    if (topArts.length) {
      for (const h of topArts) {
        const snippet = String(h.artifact.content || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        lines.push(`- **${projectDisplayName(h.repo)} · ${h.artifact.folder || 'General'}/${h.artifact.name}**${snippet ? ` — ${snippet}...` : ''}`);
      }
    } else {
      lines.push('- No matching cached artifacts found locally for these keywords.');
    }
    lines.push('', '### 3. Suggested Next Steps');
    lines.push('- Review the related artifacts and confirm exact target files.');
    lines.push('- Refine scope or edge cases while offline.');
    lines.push('- When back online, tap **Execute in Agent** below to run this plan on the cloud repo and open a PR.');
    return lines.join('\n');
  }

  const lines = [
    `**Offline Ask (${contact.name})** — running locally with zero internet (unlimited).`,
    ''
  ];
  if (topArts.length) {
    lines.push('### Matching Cached Artifacts');
    for (const h of topArts) {
      const snippet = String(h.artifact.content || '').replace(/\s+/g, ' ').trim().slice(0, 220);
      lines.push(`- **${projectDisplayName(h.repo)} · ${h.artifact.folder || 'General'}/${h.artifact.name}**: ${snippet || '(Binary / media file cached locally)'}`);
    }
    lines.push('');
  }
  if (topThreads.length) {
    lines.push('### Related Cached Chats');
    for (const h of topThreads) {
      lines.push(`- **${projectDisplayName(h.repo)} #${h.thread.number}**: ${h.thread.title}`);
    }
    lines.push('');
  }
  if (!topArts.length && !topThreads.length) {
    lines.push(`No cached artifacts or chats matched \`${trimmed}\` across ${totalArtifacts} local artifact(s).`);
    lines.push('');
  }
  lines.push('Note: Full LLM reasoning requires internet (or Local Ollama on your PC). Switch to **Agent** mode if you want to queue a cloud task that runs automatically once you reconnect.');
  return lines.join('\n');
}

function renderPendingAttachments() {
  if (!state.pendingAttachments.length) {
    els.composerAttachments.classList.add('hidden');
    els.composerAttachments.innerHTML = '';
    return;
  }
  els.composerAttachments.classList.remove('hidden');
  els.composerAttachments.innerHTML = state.pendingAttachments.map((att, idx) => `
    <div class="attach-chip">
      ${att.mediaDataUrl ? `<img src="${escapeHtml(att.mediaDataUrl)}" alt="" />` : ''}
      <span class="attach-chip-name">${escapeHtml(att.name)}</span>
      <button type="button" class="attach-chip-remove" data-rm-att="${idx}" aria-label="Remove attachment">&times;</button>
    </div>
  `).join('');

  els.composerAttachments.querySelectorAll('.attach-chip-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.rmAtt);
      state.pendingAttachments.splice(i, 1);
      renderPendingAttachments();
    });
  });
}

async function queueChatFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length) return;
  let skipped = 0;
  for (const file of files) {
    let fileName = file.name || '';
    if (!fileName && file.type?.startsWith('image/')) {
      const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      fileName = `screenshot-${Date.now()}.${ext}`;
    }
    if (!isAllowedArtifactFile(fileName)) {
      skipped++;
      continue;
    }
    try {
      const built = await buildArtifactFromFile(file, 'Chat Uploads', fileName);
      state.pendingAttachments.push({
        name: fileName,
        rawFile: file,
        content: built.content,
        mediaType: built.mediaType,
        mediaMime: built.mediaMime,
        mediaDataUrl: built.mediaDataUrl
      });
    } catch {
      skipped++;
    }
  }
  renderPendingAttachments();
  if (skipped > 0) {
    setCloudStatus(`Ignored ${skipped} unsupported file(s) — code & .md files are excluded.`);
    setTimeout(hideCloudStatus, 3200);
  }
}

function saveAttachmentsToArtifacts(attachments) {
  if (!attachments || !attachments.length) return;
  const folderKey = 'devconsole_folders_' + state.activeRepo;
  const folders = loadJson(folderKey, ['General', 'Specs', 'Architecture', 'Media', 'Chat Uploads', 'Notes']);
  const now = Date.now();
  let changed = false;

  attachments.forEach((att, idx) => {
    const folder = (att.mediaType === 'image' || att.mediaType === 'svg' || att.mediaType === 'video')
      ? 'Media'
      : 'Chat Uploads';
    if (!folders.includes(folder)) folders.push(folder);

    const existing = state.artifacts.find((a) => a.name === att.name && (a.folder || 'General') === folder);
    if (existing) {
      existing.content = att.content || existing.content;
      existing.mediaType = att.mediaType || existing.mediaType;
      existing.mediaMime = att.mediaMime || existing.mediaMime;
      existing.mediaDataUrl = att.mediaDataUrl || existing.mediaDataUrl;
      existing.enabled = true;
      existing.addedAt = now + idx;
      if (att.rawFile) saveFileBlob(existing.id, att.rawFile);
    } else {
      const count = state.artifacts.length;
      const newId = 'art-' + (now + idx) + '-' + Math.random().toString(36).slice(2, 6);
      state.artifacts.unshift({
        id: newId,
        name: att.name,
        folder,
        content: att.content,
        mediaType: att.mediaType,
        mediaMime: att.mediaMime,
        mediaDataUrl: att.mediaDataUrl,
        enabled: true,
        addedAt: now + idx,
        x: 60 + (count % 3) * 260,
        y: 80 + Math.floor(count / 3) * 180
      });
      if (att.rawFile) saveFileBlob(newId, att.rawFile);
    }
    changed = true;
  });

  if (changed) {
    saveJson(folderKey, folders);
    saveArtifacts();
  }
}

// ---------- Live Antigravity Plan Quota Sync & API Session Tracker ----------

const MODEL_DAILY_TOKEN_BUDGET = {
  // GAEO Cloud AI (Cloudflare Edge · daily neuron-equivalent token budgets)
  'cf/gemma-4-26b': 300000,
  'cf/qwen-3.8-27b': 300000,
  'cf/gpt-oss-120b': 150000,
  'cf/qwen-2.5-coder-32b': 250000,
  'cf/llama-3.3-70b': 200000,
  'cf/llama-4-scout': 400000,
  // GitHub Actions CI Runners
  'opencode/nemotron-3.5-super-vl-free': 500000,
  'opencode/flint-40b-free': 400000,
  'opencode/mimo-v2.6-flash-free': 500000,
  'google/gemini-4-neon': 100000,
  'google/gemini-4-carbon': 250000,
  'google/gemini-4-argon': 250000,
  'google/gemini-4-hydrogen': 500000,
  'anthropic/claude-sonnet-4-6': 200000,
  'anthropic/claude-opus-4-6': 100000,
  'openai/gpt-5.3-codex': 200000,
  // Direct Cloud APIs
  'gemini-3.5-flash-lite': 1000000,
  'gemini-4-hydrogen': 500000,
  'gemini-4-carbon': 250000,
  'gemini-4-argon': 250000,
  'gemini-4-neon': 100000,
  'groq': 100000,
  'groq-qwen': 100000,
  'groq-gemma': 100000,
  // Cloud VM Bridge (fallback daily estimate when live Antigravity quota isn't synced)
  'agy/gemini-4-neon': 100000,
  'agy/gemini-4-carbon': 250000,
  'agy/gemini-4-hydrogen': 500000,
  'agy/gemini-pro-orchestrator-neon': 100000,
  'agy/claude-opus-5-5': 100000,
  'agy/claude-sonnet-5-5': 200000
};

function formatCompactTokens(n) {
  const val = Math.max(0, Math.round(Number(n) || 0));
  if (val >= 1000000) return `${(val / 1000000).toFixed(val % 1000000 === 0 ? 0 : 1)}M`;
  if (val >= 1000) return `${(val / 1000).toFixed(val >= 100000 || val % 1000 === 0 ? 0 : 1)}k`;
  return String(val);
}

function todayQuotaKey() {
  return new Date().toISOString().slice(0, 10);
}

function currentIsoWeekKey() {
  const d = new Date();
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function loadQuotaStore() {
  const store = loadJson('devconsole_quota_v1', { day: todayQuotaKey(), models: {} });
  if (store.day !== todayQuotaKey()) {
    return { day: todayQuotaKey(), models: {} };
  }
  return store;
}

function saveQuotaStore(store) {
  saveJson('devconsole_quota_v1', store);
}

function loadWeeklyQuotaStore() {
  const wk = currentIsoWeekKey();
  const store = loadJson('devconsole_quota_weekly_v1', { week: wk, models: {} });
  if (store.week !== wk) {
    return { week: wk, models: {} };
  }
  return store;
}

function saveWeeklyQuotaStore(store) {
  saveJson('devconsole_quota_weekly_v1', store);
}

function normalizeQuotaModelId(id) {
  if (!id) return '';
  if (id === 'gemini') return 'gemini-4-hydrogen';
  return normalizeAntigravityModelId(id);
}

function isQuotaTrackedModel(modelId) {
  const key = normalizeQuotaModelId(modelId);
  return isAntigravityBridgeProvider(key) || Object.prototype.hasOwnProperty.call(MODEL_DAILY_TOKEN_BUDGET, key);
}

function recordTokenUsage(modelId, tokensUsed, exactRemaining = null, exactLimit = null) {
  const key = normalizeQuotaModelId(modelId);
  if (!Object.prototype.hasOwnProperty.call(MODEL_DAILY_TOKEN_BUDGET, key)) return;
  const store = loadQuotaStore();
  const prev = store.models[key] || { used: 0, limit: MODEL_DAILY_TOKEN_BUDGET[key] };
  if (typeof exactLimit === 'number' && exactLimit > 0 && typeof exactRemaining === 'number' && exactRemaining >= 0) {
    prev.limit = exactLimit;
    prev.used = Math.max(0, exactLimit - exactRemaining);
  } else if (typeof tokensUsed === 'number' && tokensUsed > 0) {
    prev.used = (prev.used || 0) + tokensUsed;
  }
  store.models[key] = prev;
  saveQuotaStore(store);

  const wStore = loadWeeklyQuotaStore();
  const wLimit = (prev.limit || MODEL_DAILY_TOKEN_BUDGET[key]) * 7;
  const wPrev = wStore.models[key] || { used: 0, limit: wLimit };
  wPrev.limit = wLimit;
  if (typeof tokensUsed === 'number' && tokensUsed > 0) {
    wPrev.used = (wPrev.used || 0) + tokensUsed;
  }
  wStore.models[key] = wPrev;
  saveWeeklyQuotaStore(wStore);

  updateQuotaBarUi();
}

function getLocalSessionQuota(modelId) {
  const key = normalizeQuotaModelId(modelId);
  const defaultLimit = MODEL_DAILY_TOKEN_BUDGET[key] || 200000;
  const store = loadQuotaStore();
  const rec = store.models[key];
  const limit = rec?.limit || defaultLimit;
  const used = rec?.used || 0;
  const remaining = Math.max(0, limit - used);
  const pct = Math.max(0, Math.min(100, Math.round((remaining / limit) * 100)));

  const wStore = loadWeeklyQuotaStore();
  const wRec = wStore.models[key];
  const weeklyLimit = wRec?.limit || (limit * 7);
  const weeklyUsed = Math.max(used, wRec?.used || 0);
  const weeklyRemaining = Math.max(0, weeklyLimit - weeklyUsed);
  const weeklyPct = Math.max(0, Math.min(100, Math.round((weeklyRemaining / weeklyLimit) * 100)));

  return { used, limit, remaining, pct, weeklyUsed, weeklyLimit, weeklyRemaining, weeklyPct };
}

function formatResetCountdown(isoStr) {
  if (!isoStr) return '';
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return '';
  const diff = ts - Date.now();
  if (diff <= 0) return 'now';
  const totalMins = Math.ceil(diff / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function getLiveUsageForModel(modelId) {
  const live = state.liveUsage;
  if (!live?.ok || !Array.isArray(live.groups) || !live.groups.length) return null;
  const raw = String(modelId || '').toLowerCase();
  const wantsClaudeGpt = /claude|gpt|anthropic|openai/.test(raw);
  const group = live.groups.find((g) => wantsClaudeGpt ? /claude|gpt/i.test(g.name || '') : /gemini/i.test(g.name || ''))
    || live.groups[0];
  if (!group || !Array.isArray(group.buckets)) return null;

  const fiveHour = group.buckets.find((b) => b.window === '5h' || /5h/i.test(b.id || '')) || null;
  const weekly = group.buckets.find((b) => b.window === 'weekly' || /weekly/i.test(b.id || '')) || null;
  return {
    groupName: group.name,
    fiveHour,
    weekly,
    fetchedAt: live.fetched_at || 0
  };
}

function updateBridgeStatusUi() {
  const hasCfg = Boolean(state.agBridgeUrl && state.agBridgeToken);
  const live = state.liveUsage;
  if (els.bridgeStatusChip) {
    if (state.bridgeSyncing) {
      els.bridgeStatusChip.textContent = 'Syncing...';
      els.bridgeStatusChip.classList.remove('active-chip');
    } else if (live?.ok) {
      const ver = state.bridgeInfo?.agy_version || live.agy_version || '';
      els.bridgeStatusChip.textContent = ver ? `Live · agy ${ver}` : 'Live · Connected';
      els.bridgeStatusChip.classList.add('active-chip');
    } else if (hasCfg) {
      els.bridgeStatusChip.textContent = 'Configured';
      els.bridgeStatusChip.classList.remove('active-chip');
    } else {
      els.bridgeStatusChip.textContent = 'Not connected';
      els.bridgeStatusChip.classList.remove('active-chip');
    }
  }
  if (els.bridgeLiveSummary) {
    if (live?.ok && Array.isArray(live.groups) && live.groups.length) {
      const bits = live.groups.map((g) => {
        const b5 = g.buckets?.find((b) => b.window === '5h');
        const bw = g.buckets?.find((b) => b.window === 'weekly');
        const shortG = /claude|gpt/i.test(g.name) ? 'Claude/GPT' : 'Gemini';
        const p5 = b5?.remaining_pct != null ? `${b5.remaining_pct}%` : '--';
        const pw = bw?.remaining_pct != null ? `${bw.remaining_pct}%` : '--';
        return `${shortG}: 5h ${p5} · Wk ${pw}`;
      });
      els.bridgeLiveSummary.textContent = `Live Antigravity quota — ${bits.join(' | ')}`;
    } else if (hasCfg && live?.error) {
      els.bridgeLiveSummary.textContent = `Bridge check: ${live.error}`;
    } else {
      els.bridgeLiveSummary.innerHTML = 'Runs your real signed-in <code>agy</code> CLI for live models, thinking effort, and real 5h / weekly quota.';
    }
  }
}

async function syncAntigravityBridge({ force = false, quiet = true, urlOverride = null, tokenOverride = null } = {}) {
  const baseUrl = String(urlOverride ?? state.agBridgeUrl ?? '').trim().replace(/\/+$/, '');
  const token = String(tokenOverride ?? state.agBridgeToken ?? '').trim();
  if (!baseUrl || !token || !navigator.onLine) {
    updateBridgeStatusUi();
    return { ok: false, error: 'Bridge URL and token required.' };
  }

  state.bridgeSyncing = true;
  els.refreshQuotaBtn?.classList.add('spinning');
  updateBridgeStatusUi();

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const [healthRes, usageRes] = await Promise.all([
      fetch(`${baseUrl}/health`, { signal: ctrl.signal }).catch(() => null),
      fetch(`${baseUrl}/v1/usage${force ? '?refresh=1' : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal
      })
    ]);
    clearTimeout(timer);

    if (healthRes?.ok) {
      state.bridgeInfo = await healthRes.json().catch(() => null);
    }
    if (!usageRes.ok) {
      const errData = await usageRes.json().catch(() => ({}));
      const msg = errData?.detail || `Bridge HTTP ${usageRes.status}`;
      if (!quiet) showGaeoToast('Bridge Sync Failed', msg);
      return { ok: false, error: msg };
    }
    const usage = await usageRes.json();
    if (usage?.ok) {
      state.liveUsage = usage;
      saveJson(STORAGE_KEYS.liveUsage, usage);
      // Sync 5-hour reset timer automatically to real Antigravity reset timestamp!
      const gemGroup = usage.groups?.find((g) => /gemini/i.test(g.name || ''));
      const b5 = gemGroup?.buckets?.find((b) => b.window === '5h');
      const resetTs = b5?.reset_time ? Date.parse(b5.reset_time) : NaN;
      if (Number.isFinite(resetTs) && resetTs > Date.now()) {
        resetTimerState = { enabled: true, nextResetAt: resetTs };
        saveJson(RESET_TIMER_KEY, resetTimerState);
        updateResetTimerUi();
      }
      if (!quiet) {
        const p5 = b5?.remaining_pct != null ? `${b5.remaining_pct}%` : '--';
        const bw = gemGroup?.buckets?.find((b) => b.window === 'weekly');
        const pw = bw?.remaining_pct != null ? `${bw.remaining_pct}%` : '--';
        showGaeoToast('Antigravity Quota Synced', `Gemini 5h: ${p5} remaining · Weekly: ${pw} remaining.`);
      }
      return { ok: true, usage };
    }
    const errMsg = usage?.error || 'Live quota unavailable from bridge.';
    state.liveUsage = { ok: false, error: errMsg, groups: [] };
    if (!quiet) showGaeoToast('Bridge Notice', errMsg);
    return { ok: false, error: errMsg };
  } catch (err) {
    const msg = err?.name === 'AbortError'
      ? 'Timed out reaching Antigravity Bridge.'
      : `Could not reach bridge at ${baseUrl}.`;
    if (!quiet) showGaeoToast('Bridge Unreachable', msg);
    return { ok: false, error: msg };
  } finally {
    state.bridgeSyncing = false;
    els.refreshQuotaBtn?.classList.remove('spinning');
    updateBridgeStatusUi();
    updateQuotaBarUi();
    if (els.modelsModal && !els.modelsModal.classList.contains('hidden')) {
      renderModelsGuide();
    }
  }
}

function getRemainingQuotaPct(modelId) {
  const key = normalizeQuotaModelId(modelId);
  if (isAntigravityBridgeProvider(key) || (state.liveUsage?.ok && /gemini-4|claude/i.test(key))) {
    const live = getLiveUsageForModel(key);
    if (live?.fiveHour?.remaining_pct != null) return live.fiveHour.remaining_pct;
    if (isAntigravityBridgeProvider(key)) return null;
  }
  const local = getLocalSessionQuota(key);
  return local ? local.pct : null;
}

function activeSelectedModelIdForQuota() {
  if (!navigator.onLine && isDirectMode()) return null;
  const active = activeComposerModelId();
  if (isLocalOllamaProvider(active)) return null;
  return normalizeQuotaModelId(active);
}

function updateQuotaBarUi() {
  if (!els.quotaBarWrap) return;
  const modelId = activeSelectedModelIdForQuota();
  if (!modelId || !isQuotaTrackedModel(modelId)) {
    els.quotaBarWrap.classList.add('hidden');
    return;
  }

  const isAgy = isAntigravityBridgeProvider(modelId);
  const eff = resolveEffortForModel(modelId);
  const effTag = eff ? ` · ${effortShortLabel(eff)}` : '';
  const niceName = (MODEL_LABELS[modelId] || MODEL_LABELS[`gemini/${modelId}`] || MODEL_LABELS[`groq/${GROQ_PROVIDER_MODELS[modelId]}`] || modelId)
    .replace(/\s*\(AGY\)$/i, '');

  const live = getLiveUsageForModel(modelId);
  const showLive = Boolean(live && (isAgy || (state.agBridgeUrl && /gemini-4|claude/i.test(modelId))));

  els.quotaBarWrap.classList.remove('hidden');
  if (els.refreshQuotaBtn) {
    els.refreshQuotaBtn.classList.toggle('hidden', !Boolean(state.agBridgeUrl && state.agBridgeToken));
  }

  if (showLive && live.fiveHour?.remaining_pct != null) {
    const p5 = live.fiveHour.remaining_pct;
    const pw = live.weekly?.remaining_pct;
    const reset5 = formatResetCountdown(live.fiveHour.reset_time) || getResetTimerShortLabel();
    if (els.quotaBarLabel) {
      const wkPart = pw != null ? ` · Wk ${pw}%` : '';
      const rstPart = reset5 ? ` · ${reset5}` : '';
      els.quotaBarLabel.textContent = `${niceName}${effTag} · 5h${rstPart}${wkPart}`;
    }
    if (els.quotaBarPct) {
      els.quotaBarPct.textContent = `${p5}%`;
      els.quotaBarPct.classList.toggle('warn', p5 <= 35 && p5 > 15);
      els.quotaBarPct.classList.toggle('low', p5 <= 15);
    }
    if (els.quotaBarFill) {
      els.quotaBarFill.style.width = `${p5}%`;
      els.quotaBarFill.classList.toggle('warn', p5 <= 35 && p5 > 15);
      els.quotaBarFill.classList.toggle('low', p5 <= 15);
      els.quotaBarFill.classList.remove('muted-bar');
    }
    return;
  }

  if (isAgy) {
    const hasBridge = Boolean(state.agBridgeUrl && state.agBridgeToken);
    if (els.quotaBarLabel) {
      els.quotaBarLabel.textContent = hasBridge
        ? `${niceName}${effTag} · Tap refresh to sync live Antigravity quota`
        : `${niceName}${effTag} · Connect Antigravity Bridge in Settings → AI for live quota`;
    }
    if (els.quotaBarPct) {
      els.quotaBarPct.textContent = hasBridge ? 'Sync' : 'Bridge';
      els.quotaBarPct.classList.remove('warn', 'low');
    }
    if (els.quotaBarFill) {
      els.quotaBarFill.style.width = '0%';
      els.quotaBarFill.classList.remove('warn', 'low');
      els.quotaBarFill.classList.add('muted-bar');
    }
    return;
  }

  // Direct API Key Mode (honestly labeled as browser session estimate, NEVER pretending to be Antigravity plan quota)
  const local = getLocalSessionQuota(modelId);
  if (!local) {
    els.quotaBarWrap.classList.add('hidden');
    return;
  }
  if (els.quotaBarLabel) {
    const leftStr = `${formatCompactTokens(local.remaining)} tok left`;
    if (isCloudGatewayModel(modelId)) {
      els.quotaBarLabel.textContent = `${niceName}${effTag} · ${leftStr}`;
    } else if (isCiRunnerModel(modelId)) {
      els.quotaBarLabel.textContent = `${niceName}${effTag} · CI · ${leftStr}`;
    } else {
      els.quotaBarLabel.textContent = `${niceName}${effTag} · ${leftStr}`;
    }
  }
  if (els.quotaBarPct) {
    els.quotaBarPct.textContent = local.used > 0 ? `~${local.pct}%` : 'Est.';
    els.quotaBarPct.classList.toggle('warn', local.used > 0 && local.pct <= 35 && local.pct > 15);
    els.quotaBarPct.classList.toggle('low', local.used > 0 && local.pct <= 15);
  }
  if (els.quotaBarFill) {
    els.quotaBarFill.style.width = `${local.used > 0 ? local.pct : 100}%`;
    els.quotaBarFill.classList.toggle('warn', local.used > 0 && local.pct <= 35 && local.pct > 15);
    els.quotaBarFill.classList.toggle('low', local.used > 0 && local.pct <= 15);
    els.quotaBarFill.classList.toggle('muted-bar', local.used === 0);
  }
}

function updateWebSearchBtnUi() {
  if (!els.webSearchBtn) return;
  const on = state.webSearchEnabled && navigator.onLine;
  els.webSearchBtn.classList.toggle('active', on);
  els.webSearchBtn.setAttribute('aria-pressed', String(on));
  els.webSearchBtn.title = on
    ? 'Live Web Search & Scraping ON (tap to toggle)'
    : 'Live Web Search & Scraping OFF (tap to enable)';
}

async function fetchWithTimeoutText(url, ms = 5500, signal = undefined) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'text/plain, application/json, */*' } });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function gatewayWebSearch(query, limit = 6, signal = undefined) {
  if (!String(state.gwSession || '').trim() && state.vaultPass) {
    await ensureGatewaySessionAuto();
  }
  const gwSession = String(state.gwSession || '').trim();
  if (!gwSession) {
    throw new Error('Unlock GAEO with your password to enable live Cloudflare web search.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 11000);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(`${GAEO_GATEWAY_URL}/v1/web/search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gwSession}`
      },
      body: JSON.stringify({ query: String(query || '').trim().slice(0, 240), limit }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data?.error || `Web search failed (${res.status})`);
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function gatewayWebScrape(targetUrl, maxChars = 9000, signal = undefined) {
  if (!String(state.gwSession || '').trim() && state.vaultPass) {
    await ensureGatewaySessionAuto();
  }
  const gwSession = String(state.gwSession || '').trim();
  if (!gwSession) {
    const md = await fetchWithTimeoutText(`https://r.jina.ai/${targetUrl}`, 7000, signal);
    if (!md) throw new Error('Unlock GAEO with your password for full server-side web scraping.');
    return { ok: true, url: targetUrl, title: targetUrl, description: '', content: md.slice(0, maxChars), links: [], method: 'reader-fallback' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(`${GAEO_GATEWAY_URL}/v1/web/scrape`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gwSession}`
      },
      body: JSON.stringify({ url: String(targetUrl || '').trim(), max_chars: maxChars }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data?.error || `Web scrape failed (${res.status})`);
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function fetchWebContextForPrompt(promptText, provider, signal = undefined) {
  if (!state.webSearchEnabled || !navigator.onLine) return '';
  const text = String(promptText || '');
  const urls = [...new Set(text.match(/https?:\/\/[^\s)<>"]+/gi) || [])].slice(0, 2);
  const chunks = [];

  // 1. Live URL Scraping via private Cloudflare Gateway (/v1/web/scrape) with reader fallback
  if (urls.length) {
    setCloudStatus(`Scraping ${urls.length === 1 ? 'web page' : `${urls.length} web pages`}...`);
    const scraped = await Promise.all(urls.map(async (u) => {
      const cleanUrl = u.replace(/[.,;!?]+$/, '');
      try {
        const res = await gatewayWebScrape(cleanUrl, 5500, signal);
        if (!res?.content) return '';
        return `=== Live Scraped Page: ${res.title || cleanUrl} (${res.url || cleanUrl}) ===\n${res.description ? `Description: ${res.description}\n` : ''}${res.content.slice(0, 5000)}`;
      } catch {
        const md = await fetchWithTimeoutText(`https://r.jina.ai/${cleanUrl}`, 6000, signal);
        if (!md || md.length < 40) return '';
        return `=== Live Scraped Page: ${cleanUrl} ===\n${md.slice(0, 4200)}`;
      }
    }));
    for (const s of scraped) if (s) chunks.push(s);
  }

  // 2. Live General Web Search via private Cloudflare Gateway (/v1/web/search)
  const wantsSearch = (
    /^\/?(web|search|google)\b/i.test(text) ||
    /\b(search google|google for|search the web|web search|look up|latest|today|current|news|price|weather|release|version|2025|2026|scrape|website|docs for|who is|what happened)\b/i.test(text)
  );
  if (wantsSearch && !chunks.length && String(state.gwSession || '').trim()) {
    setCloudStatus('Searching the live web...');
    const q = text.replace(/^\/?(web|search|google)\s*:?\s*/i, '').trim().slice(0, 200);
    try {
      const searchRes = await gatewayWebSearch(q, 6, signal);
      if (Array.isArray(searchRes?.results) && searchRes.results.length) {
        const lines = searchRes.results.map((r, i) => `${i + 1}. [${r.title}](${r.url})${r.snippet ? ` — ${r.snippet}` : ''}`);
        chunks.push(`=== Live Web Search Results for "${q}" (${searchRes.engine}) ===\n${lines.join('\n')}`);
      }
    } catch { /* tool loop can still retry via web_search */ }
  }

  return chunks.join('\n\n');
}

let cachedWorkingGeminiModel = null;

async function callGeminiWithFallback(apiKey, body, preferredModel = 'gemini-3.5-flash-lite', signal = undefined, useWebGrounding = false, thinkingEffort = '') {
  const candidates = [];
  if (preferredModel) candidates.push(preferredModel);
  if (cachedWorkingGeminiModel && !candidates.includes(cachedWorkingGeminiModel)) {
    candidates.push(cachedWorkingGeminiModel);
  }
  for (const m of ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-3.1-flash-lite']) {
    if (!candidates.includes(m)) candidates.push(m);
  }

  const sleep = (ms) => new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
    }
  });

  const tryModel = async (model, allowRetry = true, withTools = useWebGrounding, withThinking = Boolean(thinkingEffort)) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const reqBody = { ...body };
    if (withTools) reqBody.tools = [{ google_search: {} }];
    if (withThinking && thinkingEffort) {
      const eff = resolveEffortForModel(model, thinkingEffort);
      if (eff) {
        reqBody.generationConfig = {
          ...(body.generationConfig || {}),
          thinkingConfig: { thinkingLevel: eff }
        };
      }
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
      signal
    });
    if (res.ok) {
      const data = await res.json();
      cachedWorkingGeminiModel = model;
      let text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('') || '';
      const chunks = data.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = chunks
        .map((c) => c.web)
        .filter((w) => w?.uri)
        .slice(0, 4);
      if (sources.length) {
        const linksMd = sources.map((w) => `- [${w.title || w.uri}](${w.uri})`).join('\n');
        text += `\n\n**Sources:**\n${linksMd}`;
      }
      const totalTokens = data.usageMetadata?.totalTokenCount || 0;
      return {
        ok: true,
        model,
        text,
        totalTokens
      };
    }
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || '';
    } catch { /* noop */ }
    // If thinkingConfig isn't supported on a fallback model, retry cleanly without thinkingConfig
    if (withThinking && res.status === 400 && /thinking/i.test(detail)) {
      return tryModel(model, allowRetry, withTools, false);
    }
    // If google_search tool isn't supported on this model, retry cleanly without tools
    if (withTools && res.status === 400) {
      return tryModel(model, allowRetry, false, withThinking);
    }
    if (allowRetry && [500, 502, 503].includes(res.status)) {
      await sleep(350);
      return tryModel(model, false, withTools, withThinking);
    }
    return { ok: false, status: res.status, detail };
  };

  let lastErr = null;
  for (const m of candidates) {
    const r = await tryModel(m, m === candidates[0]);
    if (r.ok) return r;
    lastErr = r;
    if (r.status === 401 || r.status === 403) {
      throw new Error('Invalid Gemini API key — check Settings → AI');
    }
    if (![404, 429, 500, 502, 503].includes(r.status)) {
      throw new Error(`Gemini API ${r.status}${r.detail ? `: ${r.detail}` : ''}`);
    }
  }

  try {
    const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal });
    if (listRes.ok) {
      const listData = await listRes.json();
      const avail = (listData.models || [])
        .filter((x) => Array.isArray(x.supportedGenerationMethods) && x.supportedGenerationMethods.includes('generateContent'))
        .map((x) => String(x.name || '').replace(/^models\//, ''))
        .filter((n) => /^gemini-/i.test(n) && !/embedding|tts|image|imagen|veo|live|audio/i.test(n));
      avail.sort((a, b) => {
        const score = (s) => (
          (/gemini-4/i.test(s) ? 50 : /gemini-3/i.test(s) ? 40 : /gemini-2\.5/i.test(s) ? 30 : 10) +
          (/hydrogen|flash/i.test(s) ? 8 : 0) +
          (/lite/i.test(s) ? 4 : 0) +
          (/preview|exp/i.test(s) ? -1 : 0)
        );
        return score(b) - score(a);
      });
      for (const m of avail.slice(0, 5)) {
        if (candidates.includes(m)) continue;
        const r = await tryModel(m, false);
        if (r.ok) return r;
        lastErr = r;
        if (![404, 429, 500, 502, 503].includes(r.status)) break;
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  throw new Error(`Gemini API ${lastErr?.status || 503}${lastErr?.detail ? `: ${lastErr.detail}` : ' (temporarily overloaded — try Gemini 3.5 Flash-Lite or Groq in Models)'}`);
}

async function invokeSingleLlmTurn({
  resolvedProvider,
  selectedModelId,
  modeKind = 'ask',
  nativeAgent = false,
  cleanFastKey,
  systemPrompt,
  turns,
  visionImages,
  attachmentTextBlock,
  isPlan,
  allowWebGrounding,
  signal
}) {
  let replyText = '';
  let modelTag = '';

  if (resolvedProvider === 'cloudflare') {
    const cfModel = normalizeAntigravityModelId(selectedModelId || state.model || 'cf/gemma-4-26b');
    const eff = resolveEffortForModel(cfModel, state.thinkingEffort);
    const gwSession = String(state.gwSession || '').trim();
    if (!gwSession) {
      throw new Error('Unlock GAEO with your password (Lock screen or Settings → AI) to use GAEO Cloud AI.');
    }
    const messagesPayload = turns.map((m, idx) => {
      const isInitialLatestUser = idx === turns.length - 1 && m.role === 'user' && !m.isToolResult;
      return { role: m.role, content: m.content + (isInitialLatestUser ? attachmentTextBlock : '') };
    });
    let res;
    try {
      res = await fetch(`${GAEO_GATEWAY_URL}/v1/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gwSession}`
        },
        body: JSON.stringify({
          model: cfModel,
          effort: eff,
          mode: modeKind || (isPlan ? 'plan' : 'ask'),
          system: systemPrompt,
          messages: messagesPayload,
          temperature: effortTemperatureFor(eff, isPlan)
        }),
        signal
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new Error('Could not reach GAEO Cloud Gateway. Check your internet connection.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      localStorage.removeItem(STORAGE_KEYS.gwSession);
      state.gwSession = '';
      throw new Error('GAEO Cloud session expired. Enter your GAEO password in Settings → AI (Unlock & Fill) to refresh.');
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data?.error || `GAEO Cloud AI error (${res.status})`);
    }
    replyText = data.text || 'No response.';
    const niceCf = MODEL_LABELS[cfModel] || cfModel;
    modelTag = `${niceCf} · ${effortShortLabel(eff)}`;
    const approxIn = messagesPayload.reduce((acc, m) => acc + String(m.content || '').length, String(systemPrompt || '').length);
    const cfUsedTok = Number(data?.usage?.total_tokens) || Math.max(120, Math.ceil((approxIn + replyText.length) / 4));
    recordTokenUsage(cfModel, cfUsedTok);
  } else if (resolvedProvider === 'antigravity') {
    const bridgeBase = String(state.agBridgeUrl || '').trim().replace(/\/+$/, '');
    const bridgeTok = String(state.agBridgeToken || '').trim();
    const normModel = normalizeAntigravityModelId(selectedModelId || state.model || 'agy/gemini-4-neon');
    const cleanModel = stripModelPrefix(normModel) || 'gemini-4-neon';
    const eff = resolveEffortForModel(normModel, state.thinkingEffort);
    const nativeEff = resolveNativeBridgeEffort(normModel, eff);
    modelTag = `antigravity/${cleanModel}`;

    const convKey = agyConvStorageKey();
    const savedConvId = !turns.some((t) => t.isToolResult) ? (localStorage.getItem(convKey) || '') : '';
    const messagesPayload = turns.map((m, idx) => {
      const isInitialLatestUser = idx === turns.length - 1 && m.role === 'user' && !m.isToolResult;
      return { role: m.role, content: m.content + (isInitialLatestUser ? attachmentTextBlock : '') };
    });
    const sysWithEffort = nativeEff !== eff ? `${systemPrompt}\n\n${effortDirectiveFor(eff)}` : systemPrompt;

    let res;
    try {
      res = await fetch(`${bridgeBase}/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bridgeTok}`
        },
        body: JSON.stringify({
          system: sysWithEffort,
          messages: messagesPayload,
          mode: modeKind || (isPlan ? 'plan' : 'ask'),
          model: cleanModel,
          effort: nativeEff || undefined,
          conversation_id: savedConvId || undefined,
          native_agent: Boolean(nativeAgent)
        }),
        signal
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new Error(`Could not reach Cloud VM Bridge at ${bridgeBase}. Switch to any GAEO Cloud AI model (always on, zero PC needed).`);
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.detail || `Antigravity Bridge error (${res.status})`);
    }
    const data = await res.json();
    if (data.ok === false) {
      throw new Error(data.error || 'Antigravity Bridge returned an error');
    }
    replyText = data.text || 'No response.';
    if (data.conversation_id) {
      try { localStorage.setItem(convKey, data.conversation_id); } catch { /* ignore */ }
    }
    const baseTag = data.model || modelTag;
    modelTag = `${MODEL_LABELS[baseTag] || baseTag} · ${effortShortLabel(eff)}`;
    // Refresh live Antigravity quota in the background right after a real turn!
    syncAntigravityBridge({ force: true, quiet: true });
  } else if (resolvedProvider === 'ollama') {
    const localModel = OLLAMA_PROVIDER_MODELS[selectedModelId || state.model] || 'gemma4:12b';
    const eff = resolveEffortForModel(localModel, state.thinkingEffort);
    modelTag = `${MODEL_LABELS[`ollama/${localModel}`] || `ollama/${localModel}`} · ${effortShortLabel(eff)}`;
    const messagesPayload = [{ role: 'system', content: `${systemPrompt}\n\n${effortDirectiveFor(eff)}` }];
    turns.forEach((m, idx) => {
      const isInitialLatestUser = idx === turns.length - 1 && m.role === 'user' && !m.isToolResult;
      messagesPayload.push({ role: m.role, content: m.content + (isInitialLatestUser ? attachmentTextBlock : '') });
    });
    let res;
    try {
      res = await fetch('http://localhost:11434/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: localModel, messages: messagesPayload, temperature: effortTemperatureFor(eff, isPlan) }),
        signal
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new Error('Could not reach Local Ollama at http://localhost:11434. Start Ollama on your PC or switch to a GAEO Cloud AI model.');
    }
    if (!res.ok) throw new Error(`Local Ollama error (${res.status}) — make sure ${localModel} is pulled.`);
    const data = await res.json();
    replyText = data.choices?.[0]?.message?.content || 'No response.';
  } else if (resolvedProvider === 'gemini') {
    const contents = turns.map((m, idx) => {
      const isInitialLatestUser = idx === turns.length - 1 && m.role === 'user' && !m.isToolResult;
      const parts = [{ text: m.content + (isInitialLatestUser ? attachmentTextBlock : '') }];
      if (isInitialLatestUser && visionImages.length) {
        for (const img of visionImages) {
          const b64 = img.mediaDataUrl.split(',')[1];
          if (b64) {
            parts.push({ inlineData: { mimeType: img.mediaMime || 'image/jpeg', data: b64 } });
          }
        }
      }
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
    const preferredGemini = GEMINI_PROVIDER_MODELS[selectedModelId || state.model] || 'gemini-3.5-flash-lite';
    const eff = resolveEffortForModel(preferredGemini, state.thinkingEffort);
    const nativeGemEff = resolveNativeBridgeEffort(preferredGemini, eff);
    const payload = {
      systemInstruction: { parts: [{ text: `${systemPrompt}\n\n${effortDirectiveFor(eff)}` }] },
      contents
    };
    const geminiResult = await callGeminiWithFallback(cleanFastKey, payload, preferredGemini, signal, allowWebGrounding, nativeGemEff || eff);
    const gemLabel = MODEL_LABELS[`gemini/${geminiResult.model}`] || geminiResult.model;
    modelTag = `${gemLabel} · ${effortShortLabel(eff)}`;
    replyText = geminiResult.text || 'No response.';
    recordTokenUsage(geminiResult.model, geminiResult.totalTokens || Math.ceil(replyText.length / 3));
  } else {
    const useVision = visionImages.length > 0 && !turns.some((t) => t.isToolResult);
    const groqModel = useVision
      ? 'meta-llama/llama-4-scout-17b-16e-instruct'
      : (GROQ_PROVIDER_MODELS[selectedModelId || state.model] || 'llama-3.3-70b-versatile');
    const eff = resolveEffortForModel(groqModel, state.thinkingEffort);
    modelTag = `${MODEL_LABELS[`groq/${groqModel}`] || `groq/${groqModel}`} · ${effortShortLabel(eff)}`;
    const messagesPayload = [{ role: 'system', content: `${systemPrompt}\n\n${effortDirectiveFor(eff)}` }];
    turns.forEach((m, idx) => {
      const isInitialLatestUser = idx === turns.length - 1 && m.role === 'user' && !m.isToolResult;
      if (isInitialLatestUser && useVision) {
        const contentArr = [{ type: 'text', text: m.content + attachmentTextBlock }];
        for (const img of visionImages) {
          contentArr.push({ type: 'image_url', image_url: { url: img.mediaDataUrl } });
        }
        messagesPayload.push({ role: 'user', content: contentArr });
      } else {
        messagesPayload.push({ role: m.role, content: m.content + (isInitialLatestUser ? attachmentTextBlock : '') });
      }
    });
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cleanFastKey}`
      },
      body: JSON.stringify({
        model: groqModel,
        messages: messagesPayload,
        temperature: effortTemperatureFor(eff, isPlan)
      }),
      signal
    });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'Invalid Groq API key — check Settings' : `Groq API ${res.status}`);
    const remTok = Number(res.headers.get('x-ratelimit-remaining-tokens'));
    const limTok = Number(res.headers.get('x-ratelimit-limit-tokens'));
    const data = await res.json();
    replyText = data.choices?.[0]?.message?.content || 'No response.';
    const usedTok = data.usage?.total_tokens || Math.ceil(replyText.length / 3);
    recordTokenUsage(selectedModelId || state.model || 'groq', usedTok, Number.isFinite(remTok) && remTok >= 0 ? remTok : null, Number.isFinite(limTok) && limTok > 0 ? limTok : null);
  }

  return { replyText, modelTag };
}

function makeToolExecutionContext(allowWrite) {
  return {
    ghFetch,
    state,
    allowWrite,
    webSearch: state.webSearchEnabled && navigator.onLine
      ? (q, limit) => gatewayWebSearch(q, limit)
      : null,
    scrapeUrl: state.webSearchEnabled && navigator.onLine
      ? (u, maxChars) => gatewayWebScrape(u, maxChars)
      : null,
    addRepoToWorkspace,
    removeRepoFromWorkspace,
    switchWorkspaceContact: switchDirectContact,
    createNewProjectRepo,
    installWorkflowOnRepo,
    dispatchCloudAgentTask
  };
}

async function runInstantWorkspaceIntent(trimmed, directIntent, contact) {
  const userMsg = {
    id: 'f-' + Date.now(),
    role: 'user',
    body: trimmed,
    created_at: new Date().toISOString()
  };
  state.fastMessages.push(userMsg);
  saveJson(fastChatStorageKey(), state.fastMessages);
  renderMessages();

  setGenerating(true);
  setCloudStatus(describeToolActivity(directIntent));
  try {
    const result = await executeGaeoTool(directIntent, makeToolExecutionContext(true));
    const replyId = 'fa-' + Date.now();
    const bodyLines = result.ok
      ? [
        `**Done:** ${result.summary}.`,
        result.data?.workflow_status === 'installed'
          ? 'Installed `.github/workflows/opencode.yml` so Agent mode works immediately.'
          : (result.data?.workflow_warning ? `Note: ${result.data.workflow_warning}` : ''),
        result.url ? `GitHub: ${result.url}` : ''
      ].filter(Boolean).join('\n\n')
      : `I tried to run **${directIntent.tool}**, but GitHub returned an error:\n\n> ${result.error}`;

    state.fastMessages.push({
      id: replyId,
      role: 'assistant',
      senderRole: contact.name,
      model: 'gaeo/autonomous-tools',
      isAutonomous: true,
      toolLog: [{ tool: result.tool, summary: result.summary, ok: result.ok, url: result.url, error: result.error }],
      body: bodyLines,
      created_at: new Date().toISOString()
    });
    saveJson(fastChatStorageKey(), state.fastMessages);
    renderMessages({ animateMsgId: replyId });
    notifyTaskFinished(`${contact.name} · Done`, result.summary, { tag: 'gaeo-direct-done' });
  } finally {
    setGenerating(false);
    hideCloudStatus();
    drainPromptQueue();
  }
}

async function sendDirectPrompt(trimmed, modeKind, attachments = [], directOpts = {}) {
  const contact = activeContactInfo();
  let chosenModelId = normalizeAntigravityModelId(directOpts.overrideModel || state.model || 'cf/gemma-4-26b');
  let useCloudGateway = isCloudGatewayModel(chosenModelId);
  let useLocalOllama = isLocalOllamaProvider(chosenModelId) && !isMobileDevice();
  let useAntigravityBridge = isAntigravityBridgeProvider(chosenModelId);
  const isPlan = modeKind === 'plan';
  const isAutonomousAgent = modeKind === 'agent';
  let nativeAgent = Boolean(directOpts.nativeAgent || (useAntigravityBridge && isAutonomousAgent));

  // Offline Ask & Plan: run locally over cached artifacts & chats (unlimited, no key required)
  if (!useLocalOllama && !navigator.onLine) {
    directOpts.onAccepted?.();
    const userMsg = {
      id: 'f-' + Date.now(),
      role: 'user',
      body: trimmed,
      attachments: attachments.map((a) => ({ name: a.name, mediaType: a.mediaType, mediaMime: a.mediaMime, mediaDataUrl: a.mediaDataUrl })),
      created_at: new Date().toISOString()
    };
    state.fastMessages.push(userMsg);
    const offlineReply = runOfflineDirectReply(trimmed, isPlan, contact);
    const replyId = 'fa-' + (Date.now() + 1);
    state.fastMessages.push({
      id: replyId,
      role: 'assistant',
      senderRole: contact.name,
      model: 'offline/local-search',
      isPlan,
      isAsk: !isPlan,
      body: offlineReply,
      created_at: new Date().toISOString()
    });
    saveJson(fastChatStorageKey(), state.fastMessages);
    renderMessages({ animateMsgId: replyId });
    drainPromptQueue();
    return;
  }

  // Silently activate/refresh GAEO Cloud session if password is already saved on this device
  if (!String(state.gwSession || '').trim() && state.vaultPass) {
    await ensureGatewaySessionAuto();
  }

  // If the user has an old unconfigured direct model selected (e.g. legacy Gemini/Groq without a key, or unconfigured VM bridge),
  // seamlessly fall back to 24/7 GAEO Cloud AI whenever the gateway session is active instead of bouncing them into Settings!
  const missingBridgeCfg = useAntigravityBridge && (!state.agBridgeUrl || !state.agBridgeToken);
  const missingDirectKey = !useCloudGateway && !useLocalOllama && !useAntigravityBridge && !state.fastKey;
  if ((missingBridgeCfg || missingDirectKey) && String(state.gwSession || '').trim()) {
    chosenModelId = 'cf/gemma-4-26b';
    useCloudGateway = true;
    useLocalOllama = false;
    useAntigravityBridge = false;
    nativeAgent = false;
    selectUnifiedModel(chosenModelId);
    updateModeUi();
    showGaeoToast('Switched to GAEO Cloud AI', 'Using Gemma 4 26B (24/7 serverless) so your message sends right away.');
  }

  if (useCloudGateway && !String(state.gwSession || '').trim()) {
    openSettings('Enter your GAEO password below and tap Unlock & Fill to activate 24/7 Cloud AI — your message is safely saved.');
    document.querySelector('[data-settings-tab="ai"]')?.click();
    setTimeout(() => els.aiVaultPassQuickInput?.focus(), 140);
    return;
  }

  if (useAntigravityBridge && (!state.agBridgeUrl || !state.agBridgeToken)) {
    openSettings('Unlock GAEO Cloud AI with your password below (zero PC needed), or configure a Cloud VM URL. Your message is safely saved.');
    document.querySelector('[data-settings-tab="ai"]')?.click();
    setTimeout(() => els.aiVaultPassQuickInput?.focus(), 140);
    return;
  }

  if (!useCloudGateway && !useLocalOllama && !useAntigravityBridge && !state.fastKey) {
    openSettings('Unlock GAEO Cloud AI with your password below (no API key needed), or enter a Gemini/Groq key. Your message is safely saved.');
    document.querySelector('[data-settings-tab="ai"]')?.click();
    setTimeout(() => els.aiVaultPassQuickInput?.focus(), 140);
    return;
  }

  // Prompt passed all pre-flight checks — now clear the composer draft cleanly
  directOpts.onAccepted?.();

  const storedAttachments = attachments.map((a) => ({
    name: a.name,
    mediaType: a.mediaType,
    mediaMime: a.mediaMime,
    mediaDataUrl: a.mediaDataUrl
  }));
  const userMsg = {
    id: 'f-' + Date.now(),
    role: 'user',
    body: trimmed,
    attachments: storedAttachments,
    created_at: new Date().toISOString()
  };
  state.fastMessages.push(userMsg);
  saveJson(fastChatStorageKey(), state.fastMessages);
  renderMessages();

  const ctrl = new AbortController();
  state.activeAbort = ctrl;
  setGenerating(true);
  const effActive = resolveEffortForModel(chosenModelId, state.thinkingEffort);
  const statusModelHint = MODEL_LABELS[chosenModelId] ? `${MODEL_LABELS[chosenModelId].replace(/\s*\(AGY\)$/i, '')}${effActive ? ` (${effortShortLabel(effActive)})` : ''}` : contact.name;
  setCloudStatus(
    isPlan
      ? `${statusModelHint} is inspecting & planning...`
      : (isAutonomousAgent ? `${statusModelHint} is working autonomously...` : `${statusModelHint} is thinking...`)
  );

  let wasAborted = false;
  try {
    const cleanFastKey = String(state.fastKey || '').trim().replace(/^["']|["']$/g, '');
    if (!useCloudGateway && !useLocalOllama && !useAntigravityBridge && /^(ghp_|github_pat_|gho_|ghu_)/i.test(cleanFastKey)) {
      throw new Error('Your direct API key looks like a GitHub token. Switch to a GAEO Cloud AI model (no key needed) or enter a Gemini/Groq key.');
    }
    const resolvedProvider = useCloudGateway
      ? 'cloudflare'
      : (useAntigravityBridge
        ? 'antigravity'
        : (useLocalOllama
          ? 'ollama'
          : (cleanFastKey.startsWith('AIza')
            ? 'gemini'
            : (cleanFastKey.startsWith('gsk_')
              ? 'groq'
              : (isGeminiProvider(chosenModelId) ? 'gemini' : 'groq')))));

    const [projectsBrief, webBlock] = await Promise.all([
      fetchProjectsBriefForContact(contact),
      fetchWebContextForPrompt(trimmed, resolvedProvider, ctrl.signal)
    ]);
    const artifactsLimit = useCloudGateway ? 5500 : 14000;
    const artifactsBlock = compileActiveArtifacts(artifactsLimit);
    const toolsEnabled = Boolean(navigator.onLine && (state.token || (state.webSearchEnabled && state.gwSession)));
    const allowWriteTools = Boolean(state.token && navigator.onLine) && !isPlan;

    const modeInstruction = isPlan
      ? `You are in PLAN mode (read-only). ${STRICT_HONESTY_RULE} You can use read tools to inspect real files on any accessible repo before proposing a plan. Produce a crisp, actionable implementation plan with: 1) Goal, 2) Exact files to create or update, 3) Step-by-step tasks, 4) Edge cases & how to test.`
      : (isAutonomousAgent
        ? `You are in FULL AUTONOMY AGENT mode. ${STRICT_HONESTY_RULE} Act decisively using your tools to add/create repos, read/edit/delete remote files, create branches, open/merge PRs, or delegate heavy builds to cloud OpenCode runners via dispatch_cloud_agent. Never tell the user to do something manually when you have a tool for it.`
        : `You are in ASK mode with live autonomous GitHub & workspace tools. ${STRICT_HONESTY_RULE} Answer questions concisely, and whenever Ricksmer asks you to access, add, inspect, edit, or create a remote repo or file, execute the appropriate <gaeo_tool> immediately instead of refusing.`);

    const toolsPrompt = toolsEnabled
      ? buildToolsSystemPrompt({
        allowWrite: allowWriteTools,
        activeRepo: contact.repo || state.activeRepo,
        workspaceRepos: state.repos,
        ownerHint: (state.activeRepo || DEFAULT_REPOS[0] || 'Ricksmer/repo').split('/')[0]
      })
      : '';

    const systemPrompt = [
      contact.persona,
      modeInstruction,
      buildInlineRedirectPrompt(),
      toolsPrompt,
      projectsBrief,
      artifactsBlock ? `Uploaded Context Artifacts:\n${artifactsBlock}` : '',
      webBlock ? `Live Web / Scraped Context:\n${webBlock}` : ''
    ].filter(Boolean).join('\n\n');

    const recent = getUnifiedMessages().slice(-12).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: stripInternalTags(m.body),
      attachments: m.attachments || []
    }));

    const visionImages = attachments.filter((a) => a.mediaDataUrl && (a.mediaType === 'image' || a.mediaType === 'video'));
    const attachmentTextBlock = attachments.length
      ? `\n\n[Attached files saved to Artifacts: ${attachments.map((a) => `${a.name} (${a.mediaType})`).join(', ')}]`
      : '';

    const looksLikeRepoTask = /\b(repo|repository|project|github|file|branch|pr|pull request|commit|issue|add|create|edit|read|code|slopmaxxx|gitutor|klaro)\b/i.test(trimmed);
    const MAX_TOOL_STEPS = toolsEnabled ? 10 : 1;
    const turns = [...recent];
    const executedTools = [];
    const toolCtx = makeToolExecutionContext(allowWriteTools);

    let finalReplyText = '';
    let finalModelTag = '';

    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const useGrounding =
        step === 0 &&
        !looksLikeRepoTask &&
        state.webSearchEnabled &&
        navigator.onLine;

      const { replyText, modelTag } = await invokeSingleLlmTurn({
        resolvedProvider,
        selectedModelId: chosenModelId,
        modeKind,
        nativeAgent,
        cleanFastKey,
        systemPrompt,
        turns,
        visionImages: step === 0 ? visionImages : [],
        attachmentTextBlock: step === 0 ? attachmentTextBlock : '',
        isPlan,
        allowWebGrounding: useGrounding,
        signal: ctrl.signal
      });

      finalReplyText = replyText;
      finalModelTag = modelTag;

      if (!toolsEnabled) break;
      const toolCalls = extractToolCalls(replyText);
      if (!toolCalls.length) break;

      const stepResults = [];
      for (const call of toolCalls.slice(0, 5)) {
        if (ctrl.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        setCloudStatus(`${contact.name}: ${describeToolActivity(call)}`);
        const res = await executeGaeoTool(call, toolCtx);
        executedTools.push({
          tool: res.tool || call.tool,
          summary: res.summary || call.tool,
          ok: Boolean(res.ok),
          url: res.url || '',
          error: res.error || ''
        });
        stepResults.push(res);
      }

      turns.push({ role: 'assistant', content: replyText });
      turns.push({
        role: 'user',
        isToolResult: true,
        content: `<gaeo_tool_result>\n${JSON.stringify(stepResults, null, 2).slice(0, 24000)}\n</gaeo_tool_result>\nContinue using more <gaeo_tool> calls if needed, or provide a concise final response summarizing what you actually executed.`
      });
      setCloudStatus(`${contact.name} is reviewing tool results...`);
    }

    const cleanedFinal = stripToolProtocol(finalReplyText) || (
      executedTools.length
        ? executedTools.map((t) => `${t.ok ? '- **Done:**' : '- **Failed:**'} ${t.summary}`).join('\n')
        : 'No response.'
    );

    const replyId = 'fa-' + Date.now();
    state.fastMessages.push({
      id: replyId,
      role: 'assistant',
      senderRole: contact.name,
      model: finalModelTag,
      isPlan,
      isAsk: modeKind === 'ask',
      isAutonomous: isAutonomousAgent || executedTools.length > 0,
      toolLog: executedTools.length ? executedTools : undefined,
      body: cleanedFinal,
      created_at: new Date().toISOString()
    });
    saveJson(fastChatStorageKey(), state.fastMessages);
    renderMessages({ animateMsgId: replyId });
    notifyTaskFinished(
      `${contact.name} · ${isPlan ? 'Plan' : (executedTools.length ? 'Actions Complete' : 'Ready')}`,
      stripInternalTags(cleanedFinal),
      { tag: 'gaeo-direct-done' }
    );
  } catch (err) {
    if (err?.name === 'AbortError') {
      wasAborted = true;
    } else {
      alert(`${isPlan ? 'Plan' : (isAutonomousAgent ? 'Agent' : 'Ask')} error: ${err.message}`);
    }
  } finally {
    if (state.activeAbort === ctrl) state.activeAbort = null;
    setGenerating(false);
    hideCloudStatus();
    if (!wasAborted) {
      drainPromptQueue();
    }
  }
}

// ---------- Agent Mode (Autonomous Multi-Repo GAEO + GitHub Actions Cloud Runner) ----------

async function sendPrompt(text, opts = {}) {
  const attachments = opts.attachments || [...state.pendingAttachments];
  let trimmed = text.trim();
  if (!trimmed && !attachments.length) return;
  if (!trimmed && attachments.length) {
    trimmed = `Review the attached ${attachments.length === 1 ? attachments[0].name : `${attachments.length} files`}.`;
  }

  const draftKeyAtSubmit = draftStorageKey();
  const consumeComposerDraft = () => {
    if (opts.fromComposer) clearPromptDraft(draftKeyAtSubmit);
  };

  const effectiveMode = opts.forceAgent ? 'agent' : (opts.overrideMode || state.mode);

  // If a response is currently generating, queue follow-up prompts instead of blocking!
  if (state.isGenerating && !opts.bypassQueue) {
    if (!opts.attachments && state.pendingAttachments.length) {
      saveAttachmentsToArtifacts(attachments);
      state.pendingAttachments = [];
      renderPendingAttachments();
    }
    consumeComposerDraft();
    enqueuePrompt(trimmed, effectiveMode, attachments);
    return;
  }

  // Automatically save every chat-uploaded file/photo/SVG/video into Artifacts
  if (!opts.attachments && state.pendingAttachments.length) {
    saveAttachmentsToArtifacts(attachments);
    state.pendingAttachments = [];
    renderPendingAttachments();
  }

  // Quick slash command: /newrepo <name> [optional task]
  const newRepoCmd = trimmed.match(/^\/newrepo\s+([a-zA-Z0-9._-]+)(?:\s+([\s\S]+))?$/i);
  if (newRepoCmd) {
    consumeComposerDraft();
    openNewRepoModal({
      name: newRepoCmd[1],
      description: '',
      isPrivate: true,
      task: (newRepoCmd[2] || '').trim()
    });
    return;
  }

  const activeModel = normalizeAntigravityModelId(opts.model || state.model || 'cf/gemma-4-26b');
  const isCiModel = isCiRunnerModel(activeModel);

  // Non-CI models (GAEO Cloud AI, Antigravity Bridge, Direct Gemini/Groq, Ollama) work universally across Ask, Plan, AND Agent!
  if (!opts.forceCloudRunner && !isCiModel) {
    await sendDirectPrompt(trimmed, effectiveMode, attachments, {
      overrideModel: activeModel,
      nativeAgent: isAntigravityBridgeProvider(activeModel) && effectiveMode === 'agent',
      onAccepted: consumeComposerDraft
    });
    return;
  }

  if (!state.token) {
    openSettings('Unlock GAEO with your password or enter your GitHub token to run Cloud CI models — your message is safely saved.');
    return;
  }

  const contact = activeContactInfo();

  // Handle direct workspace add-repo intents immediately even when a CI model is chosen
  if (!opts.forceCloudRunner && navigator.onLine && effectiveMode === 'agent') {
    const directIntent = tryDetectDirectWorkspaceIntent(trimmed);
    if (directIntent) {
      consumeComposerDraft();
      await runInstantWorkspaceIntent(trimmed, directIntent, contact);
      return;
    }
  }

  const repo = opts.repo || contact.repo || state.activeRepo;
  const model = activeModel;
  const eff = resolveEffortForModel(model, state.thinkingEffort);
  const roleTag = opts.role || contact.roleTag;
  const issueNumber = opts.issueNumber !== undefined ? opts.issueNumber : (state.activeThread?.number ?? null);

  if (!navigator.onLine) {
    consumeComposerDraft();
    state.outbox.push({
      id: 'q-' + Date.now(),
      repo,
      role: roleTag,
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

  // Security guard: NEVER paste private context artifacts into PUBLIC GitHub Issues
  const canEmbedArtifacts = await isRepoPrivate(repo);
  const artifactsText = canEmbedArtifacts ? compileActiveArtifacts(6000) : '';
  const artifactSection = artifactsText
    ? `\n\n<context_artifacts>\n${artifactsText}\n</context_artifacts>`
    : '';
  const ciModePrefix = effectiveMode === 'ask'
    ? 'ASK ONLY — do NOT modify files or open PRs. Answer concisely:\n\n'
    : (effectiveMode === 'plan'
      ? 'PLAN ONLY — do NOT edit any files. Inspect the repo and return a step-by-step plan:\n\n'
      : '');
  const payloadBody = `/oc [role:${roleTag}] [model:${model}] [effort:${eff}]\n${ciModePrefix}${trimmed}${artifactSection}`;

  const hadActiveArtifacts = !canEmbedArtifacts && state.artifacts.some((a) => a.enabled);
  setCloudStatus(
    hadActiveArtifacts
      ? `Sending to ${contact.name} (artifacts kept private — public repo)...`
      : `Sending to ${contact.name} (${MODEL_LABELS[model] || model})...`
  );
  els.sendBtn.disabled = true;

  try {
    let targetIssue = state.activeThread;
    let sentCommentId = null;

    if (!issueNumber) {
      const prevDraftKey = fastChatStorageKey();
      const carriedDraft = [...state.fastMessages];
      const title = trimmed.length > 64 ? trimmed.slice(0, 61) + '...' : trimmed;
      const created = await ghFetch(`/repos/${repo}/issues`, {
        method: 'POST',
        body: JSON.stringify({ title, body: payloadBody })
      });
      targetIssue = created;
      state.activeThread = created;
      state.threads = [created, ...state.threads.filter((t) => t.number !== created.number)];
      // Preserve any Ask/Plan conversation from this same chat inside the newly created thread
      if (carriedDraft.length) {
        saveJson(fastChatStorageKey(), carriedDraft);
        saveJson(prevDraftKey, []);
        state.fastMessages = carriedDraft;
      }
      renderThreads();
      els.chatTitle.textContent = created.title;
      els.chatSubtitle.textContent = `${repo.split('/')[1] || repo} · #${created.number} · Agent`;
      updateScheduleButton();
      state.messages = [{ id: `issue-${created.number}`, role: 'user', body: payloadBody, created_at: created.created_at }];
      renderMessages();
      consumeComposerDraft();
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
      consumeComposerDraft();
    }

    if (targetIssue && state.activeThread?.number === targetIssue.number) {
      startPollingForReply(targetIssue, sentCommentId, model);
    }
    recordTokenUsage(model, Math.max(1200, Math.ceil(payloadBody.length / 3)));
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
  gaeoBuddy.setThinking(true);
  if (runUrl) {
    els.cloudRunLink.href = runUrl;
    els.cloudRunLink.classList.remove('hidden');
  } else {
    els.cloudRunLink.classList.add('hidden');
  }
}

function hideCloudStatus() {
  els.cloudStatusBar.classList.add('hidden');
  gaeoBuddy.setThinking(false);
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
  state.activeAgentJob = null;
  if (!state.activeAbort) setGenerating(false);
  hideCloudStatus();
}

async function pollActiveAgentJobOnce() {
  const job = state.activeAgentJob;
  if (!job || !navigator.onLine) return;
  if (Date.now() - job.startedAt > 12 * 60 * 1000) {
    setCloudStatus('Still running — tap Refresh to check later.');
    clearInterval(state.pollTimer);
    state.pollTimer = null;
    state.activeAgentJob = null;
    setGenerating(false);
    return;
  }

  try {
    const [comments, runsData] = await Promise.all([
      ghFetch(`/repos/${job.repo}/issues/${job.issue.number}/comments?per_page=100`),
      ghFetch(`/repos/${job.repo}/actions/runs?per_page=3`).catch(() => null)
    ]);

    const latestRun = runsData?.workflow_runs?.[0];
    if (latestRun) {
      if (latestRun.status === 'queued') {
        setCloudStatus(`Queued (${job.contactName} · ${job.modelName})...`, latestRun.html_url);
      } else if (latestRun.status === 'in_progress') {
        setCloudStatus(`${job.contactName} is working (${job.modelName})...`, latestRun.html_url);
      }
    }

    const botReply = comments.find((c) => {
      const isBot = c.user?.type === 'Bot' || c.user?.login === 'github-actions[bot]';
      if (!isBot) return false;
      if (job.afterCommentId) return c.id > job.afterCommentId;
      return new Date(c.created_at).getTime() >= job.startedAt - 10000;
    });

    if (botReply) {
      const viewingSame = state.activeThread?.number === job.issue.number && state.activeRepo === job.repo;
      stopPolling();
      if (viewingSame) {
        await loadMessages(job.issue);
      }
      notifyTaskFinished(
        `${job.contactName} · Agent Finished`,
        stripInternalTags(botReply.body || 'Pull request or reply is ready.'),
        {
          forceOsNotify: true,
          alwaysToast: true,
          otherChat: !viewingSame,
          tag: `gaeo-agent-${job.issue.number}`,
          onClick: () => {
            if (!viewingSame) selectThread({ ...job.issue, _repo: job.repo });
          }
        }
      );
      drainPromptQueue();
    } else if (latestRun && latestRun.status === 'completed' && latestRun.conclusion !== 'success') {
      setCloudStatus(`Run ended: ${latestRun.conclusion}`, latestRun.html_url);
      clearInterval(state.pollTimer);
      state.pollTimer = null;
      state.activeAgentJob = null;
      setGenerating(false);
      notifyTaskFinished(`${job.contactName} · Run ${latestRun.conclusion}`, 'Tap to inspect the workflow logs.', {
        forceOsNotify: true,
        alwaysToast: true,
        tag: `gaeo-agent-fail-${job.issue.number}`
      });
    }
  } catch { /* retry next tick */ }
}

function startPollingForReply(issue, afterCommentId, model) {
  stopPolling();
  const startedAt = Date.now();
  const contactName = activeContactInfo().name;
  const modelName = MODEL_LABELS[model] || model;
  state.activeAgentJob = {
    repo: state.activeRepo,
    issue,
    afterCommentId,
    model,
    modelName,
    contactName,
    startedAt
  };
  setGenerating(true);
  setCloudStatus(`Waiting for ${contactName} (${modelName})...`);

  state.pollTimer = setInterval(pollActiveAgentJobOnce, 4000);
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
      role: item.role,
      model: item.model,
      issueNumber: item.issueNumber,
      forceAgent: true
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
      await ghFetch(`/repos/${state.activeRepo}/labels`, {
        method: 'POST',
        body: JSON.stringify({ name: 'ai-todo', color: '6366f1', description: 'Queued for daily 8 AM run' })
      }).catch(() => { });
      await ghFetch(`/repos/${state.activeRepo}/issues/${issue.number}/labels`, {
        method: 'POST',
        body: JSON.stringify({ labels: ['ai-todo'] })
      });
      issue.labels = [...(issue.labels || []), { name: 'ai-todo' }];
    }
    updateScheduleButton();
    renderThreads();
  } catch (err) {
    alert(`Could not update schedule label: ${err.message}`);
  } finally {
    els.scheduleToggleBtn.disabled = false;
  }
}

let drawerHideTimer = null;
function openDrawer() {
  clearTimeout(drawerHideTimer);
  els.sidebar.classList.add('open');
  els.drawerBackdrop.classList.remove('hidden');
  void els.drawerBackdrop.offsetWidth;
  requestAnimationFrame(() => els.drawerBackdrop.classList.add('is-open'));
}
function closeDrawer() {
  clearTimeout(drawerHideTimer);
  els.sidebar.classList.remove('open');
  els.drawerBackdrop.classList.remove('is-open');
  drawerHideTimer = setTimeout(() => {
    if (!els.sidebar.classList.contains('open')) {
      els.drawerBackdrop.classList.add('hidden');
    }
  }, 280);
}

function syncMobileModelVisibility() {
  const mobile = isMobileDevice();
  for (const sel of [els.modelSelect, els.fastProviderSelect, els.fastModelSelect]) {
    if (!sel) continue;
    sel.querySelectorAll('[data-local-only="1"]').forEach((el) => {
      el.hidden = mobile;
      el.disabled = mobile;
    });
  }
  if (mobile && isLocalOllamaProvider(state.model)) {
    selectUnifiedModel('cf/gemma-4-26b');
  }
}

function openSettings(message = '') {
  syncMobileModelVisibility();
  els.tokenInput.value = state.token;
  els.reposInput.value = state.repos.join('\n');
  const mergedPreviews = { ...DEFAULT_PREVIEW_URLS, ...(state.previewUrls || {}) };
  els.previewUrlsInput.value = Object.entries(mergedPreviews)
    .map(([r, u]) => `${r} = ${u}`)
    .join('\n');
  els.syncRepoInput.value = state.syncRepo;
  els.vaultPassInput.value = state.vaultPass;
  if (els.aiVaultPassQuickInput) els.aiVaultPassQuickInput.value = state.vaultPass;
  const normModel = activeComposerModelId();
  if ([...els.fastProviderSelect.options].some((o) => o.value === normModel)) {
    els.fastProviderSelect.value = normModel;
  }
  els.fastKeyInput.value = state.fastKey;
  if (els.agBridgeUrlInput) els.agBridgeUrlInput.value = state.agBridgeUrl;
  if (els.agBridgeTokenInput) els.agBridgeTokenInput.value = state.agBridgeToken;
  updateEffortUi();
  updateBridgeStatusUi();
  els.settingsStatus.textContent = message;
  els.settingsStatus.className = 'settings-status';
  openAnimatedModal(els.settingsModal, { onClose: closeSettings });
  requestAnimationFrame(() => {
    document.querySelector('.settings-tabs')?._syncSegmented?.(false);
    els.settingsEffortSwitch?._syncSegmented?.(false);
    document.getElementById('themeSwitch')?._syncSegmented?.(false);
  });
}
function closeSettings() {
  closeAnimatedModal(els.settingsModal);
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
  const parsedPreviews = {};
  for (const line of els.previewUrlsInput.value.split('\n')) {
    const m = line.trim().match(/^([^/\s=]+\/[^/\s=]+)\s*=\s*(https?:\/\/\S+)$/i);
    if (m) parsedPreviews[m[1].trim()] = m[2].trim();
  }
  state.previewUrls = parsedPreviews;
  const syncRepo = els.syncRepoInput.value.trim();
  if (/^[^/\s]+\/[^/\s]+$/.test(syncRepo)) state.syncRepo = syncRepo;
  const typedPass = (els.aiVaultPassQuickInput?.value || els.vaultPassInput.value || '').trim();
  state.vaultPass = typedPass;
  if (els.vaultPassInput) els.vaultPassInput.value = typedPass;
  if (els.aiVaultPassQuickInput) els.aiVaultPassQuickInput.value = typedPass;
  selectUnifiedModel(els.fastProviderSelect.value);
  state.fastKey = els.fastKeyInput.value.trim();
  state.agBridgeUrl = (els.agBridgeUrlInput?.value || '').trim().replace(/\/+$/, '');
  state.agBridgeToken = (els.agBridgeTokenInput?.value || '').trim();
  if (!repos.includes(state.activeRepo)) state.activeRepo = repos[0];

  localStorage.setItem(STORAGE_KEYS.token, token);
  saveJson(STORAGE_KEYS.repos, repos);
  saveJson(STORAGE_KEYS.previewUrls, parsedPreviews);
  pushSyncedWorkspaceRepos();
  localStorage.setItem(STORAGE_KEYS.activeRepo, state.activeRepo);
  localStorage.setItem(STORAGE_KEYS.syncRepo, state.syncRepo);
  localStorage.setItem(STORAGE_KEYS.vaultPass, state.vaultPass);
  localStorage.setItem(STORAGE_KEYS.fastProvider, state.fastProvider);
  localStorage.setItem(STORAGE_KEYS.fastKey, state.fastKey);
  localStorage.setItem(STORAGE_KEYS.agBridgeUrl, state.agBridgeUrl);
  localStorage.setItem(STORAGE_KEYS.agBridgeToken, state.agBridgeToken);

  // If the user typed their GAEO password and tapped Save directly (without tapping Unlock & Fill), activate Cloud AI too!
  if (typedPass && !String(state.gwSession || '').trim() && navigator.onLine) {
    const gwRes = await unlockViaGatewayPassword(typedPass);
    if (gwRes.ok) {
      state.gwSession = localStorage.getItem(STORAGE_KEYS.gwSession) || state.gwSession;
      state.token = localStorage.getItem(STORAGE_KEYS.token) || state.token;
      state.agBridgeUrl = localStorage.getItem(STORAGE_KEYS.agBridgeUrl) || state.agBridgeUrl;
      state.agBridgeToken = localStorage.getItem(STORAGE_KEYS.agBridgeToken) || state.agBridgeToken;
      state.previewUrls = loadJson(STORAGE_KEYS.previewUrls, DEFAULT_PREVIEW_URLS);
      if (els.tokenInput && state.token) els.tokenInput.value = state.token;
      if (els.agBridgeUrlInput && state.agBridgeUrl) els.agBridgeUrlInput.value = state.agBridgeUrl;
      if (els.agBridgeTokenInput && state.agBridgeToken) els.agBridgeTokenInput.value = state.agBridgeToken;
      if (!isCloudGatewayModel(state.model) && !isCiRunnerModel(state.model) && !hasDirectLlmConfigured(state.model)) {
        selectUnifiedModel('cf/gemma-4-26b');
      }
    }
  }

  state.repoVisibility = {};
  renderRepoSelect();
  updatePreviewButton();
  loadArtifacts();
  pullSyncedArtifacts();
  updateModeUi();
  if (state.agBridgeUrl && state.agBridgeToken) {
    syncAntigravityBridge({ force: true, quiet: true });
  } else {
    updateBridgeStatusUi();
  }
  if (state.vaultPass && state.token && (state.agBridgeUrl || state.fastKey)) {
    pushSyncedAiKeychain(state.vaultPass);
  }

  const finalToken = state.token || token;
  if (finalToken && navigator.onLine) {
    els.settingsStatus.textContent = 'Verifying @Ricksmer...';
    els.settingsStatus.className = 'settings-status';
    const check = await verifyOwnerGitHubToken(finalToken);
    if (!check.ok) {
      els.settingsStatus.textContent = check.error;
      els.settingsStatus.className = 'settings-status err';
      return;
    }
    els.settingsStatus.textContent = `Verified owner @${check.login}`;
    els.settingsStatus.className = 'settings-status ok';
    await loadThreads();
    setTimeout(closeSettings, 600);
  } else {
    closeSettings();
    await loadThreads();
  }
}

// Event bindings
els.menuBtn.addEventListener('click', openDrawer);
els.closeSidebarBtn.addEventListener('click', closeDrawer);
els.drawerBackdrop.addEventListener('click', closeDrawer);
els.newChatBtn.addEventListener('click', startNewChat);
els.refreshThreadsBtn.addEventListener('click', loadThreads);
els.refreshChatBtn.addEventListener('click', () => {
  if (state.mode === 'agent' && state.activeThread) loadMessages(state.activeThread);
  else loadThreads();
});
els.scheduleToggleBtn.addEventListener('click', toggleScheduleLabel);
els.flushOutboxBtn.addEventListener('click', flushOutbox);
els.openSettingsBtn.addEventListener('click', () => { closeDrawer(); openSettings(); });
document.querySelectorAll('[data-settings-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    const key = tab.dataset.settingsTab;
    document.querySelectorAll('[data-settings-tab]').forEach((t) => {
      const isAct = t.dataset.settingsTab === key;
      t.classList.toggle('active', isAct);
      t.setAttribute('aria-selected', String(isAct));
    });
    document.querySelectorAll('[data-settings-panel]').forEach((p) => {
      p.classList.toggle('active', p.dataset.settingsPanel === key);
    });
    requestAnimationFrame(() => {
      els.settingsEffortSwitch?._syncSegmented?.(false);
      document.getElementById('themeSwitch')?._syncSegmented?.(false);
    });
  });
});
els.aiVaultPassQuickInput?.addEventListener('input', () => {
  if (els.vaultPassInput) els.vaultPassInput.value = els.aiVaultPassQuickInput.value;
});
els.vaultPassInput?.addEventListener('input', () => {
  if (els.aiVaultPassQuickInput) els.aiVaultPassQuickInput.value = els.vaultPassInput.value;
});
els.unlockKeychainBtn?.addEventListener('click', async () => {
  const pass = (els.aiVaultPassQuickInput?.value || els.vaultPassInput?.value || '').trim();
  if (!pass) {
    els.settingsStatus.textContent = 'Enter your GAEO password first.';
    els.settingsStatus.className = 'settings-status err';
    return;
  }
  state.vaultPass = pass;
  localStorage.setItem(STORAGE_KEYS.vaultPass, pass);
  els.unlockKeychainBtn.disabled = true;
  els.unlockKeychainBtn.textContent = 'Unlocking...';

  // 1. Unlock Private Cloudflare Gateway (Cloud AI session + GitHub + Bridge Token + Preview URLs)
  const gwRes = await unlockViaGatewayPassword(pass);
  if (gwRes.ok) {
    state.gwSession = localStorage.getItem(STORAGE_KEYS.gwSession) || state.gwSession;
    state.token = localStorage.getItem(STORAGE_KEYS.token) || state.token;
    state.agBridgeUrl = localStorage.getItem(STORAGE_KEYS.agBridgeUrl) || state.agBridgeUrl;
    state.agBridgeToken = localStorage.getItem(STORAGE_KEYS.agBridgeToken) || state.agBridgeToken;
    state.previewUrls = loadJson(STORAGE_KEYS.previewUrls, DEFAULT_PREVIEW_URLS);
    if (els.tokenInput) els.tokenInput.value = state.token;
    if (els.agBridgeUrlInput) els.agBridgeUrlInput.value = state.agBridgeUrl;
    if (els.agBridgeTokenInput) els.agBridgeTokenInput.value = state.agBridgeToken;
    const mergedPreviews = { ...DEFAULT_PREVIEW_URLS, ...(state.previewUrls || {}) };
    if (els.previewUrlsInput) {
      els.previewUrlsInput.value = Object.entries(mergedPreviews).map(([r, u]) => `${r} = ${u}`).join('\n');
    }
    if (!isCloudGatewayModel(state.model) && !isCiRunnerModel(state.model) && !hasDirectLlmConfigured(state.model)) {
      selectUnifiedModel('cf/gemma-4-26b');
    }
    updatePreviewButton();
  }

  // 2. Also merge optional private-repo AES-256 AI Keychain if present
  const vaultRes = state.token ? await pullSyncedAiKeychain({ passOverride: pass, force: true }) : { ok: false };

  els.unlockKeychainBtn.disabled = false;
  els.unlockKeychainBtn.textContent = 'Unlock & Fill';
  if (gwRes.ok || vaultRes.ok) {
    els.settingsStatus.textContent = gwRes.ok
      ? 'GAEO Cloud AI, GitHub, Bridge Token & Preview URLs unlocked.'
      : 'AI Keychain unlocked — Bridge, keys, model, and effort restored.';
    els.settingsStatus.className = 'settings-status ok';
    updateModeUi();
    updateBridgeStatusUi();
    if (state.agBridgeUrl && state.agBridgeToken) {
      syncAntigravityBridge({ force: true, quiet: true });
    }
    if (gwRes.ok && els.promptInput?.value?.trim()) {
      setTimeout(() => {
        closeSettings();
        els.promptInput.focus();
        showGaeoToast('GAEO Cloud AI Ready', 'Your saved message is still in the field — tap Send.');
      }, 600);
    }
  } else {
    els.settingsStatus.textContent = gwRes.error || vaultRes.error || 'Incorrect password.';
    els.settingsStatus.className = 'settings-status err';
  }
});
els.saveKeychainBtn?.addEventListener('click', async () => {
  const pass = (els.aiVaultPassQuickInput?.value || els.vaultPassInput?.value || '').trim();
  if (pass.length < 4) {
    els.settingsStatus.textContent = 'Choose a Master Vault Password (4+ characters) to encrypt your keys.';
    els.settingsStatus.className = 'settings-status err';
    return;
  }
  state.vaultPass = pass;
  state.agBridgeUrl = (els.agBridgeUrlInput?.value || '').trim().replace(/\/+$/, '');
  state.agBridgeToken = (els.agBridgeTokenInput?.value || '').trim();
  state.fastKey = (els.fastKeyInput?.value || '').trim();
  state.fastProvider = els.fastProviderSelect?.value || state.fastProvider;
  localStorage.setItem(STORAGE_KEYS.vaultPass, pass);
  localStorage.setItem(STORAGE_KEYS.agBridgeUrl, state.agBridgeUrl);
  localStorage.setItem(STORAGE_KEYS.agBridgeToken, state.agBridgeToken);
  localStorage.setItem(STORAGE_KEYS.fastKey, state.fastKey);
  localStorage.setItem(STORAGE_KEYS.fastProvider, state.fastProvider);
  els.saveKeychainBtn.disabled = true;
  els.saveKeychainBtn.textContent = 'Encrypting...';
  const res = await pushSyncedAiKeychain(pass);
  els.saveKeychainBtn.disabled = false;
  els.saveKeychainBtn.textContent = 'Save to Vault';
  if (res.ok) {
    els.settingsStatus.textContent = 'Encrypted AI Keychain saved to your private sync repo.';
    els.settingsStatus.className = 'settings-status ok';
  } else {
    els.settingsStatus.textContent = res.error;
    els.settingsStatus.className = 'settings-status err';
  }
});
els.lockAppBtn?.addEventListener('click', lockSessionNow);
els.savePasscodeBtn?.addEventListener('click', async () => {
  const val = (els.appPasscodeInput?.value || '').trim();
  const enabled = await setAppPasscode(val);
  if (els.appPasscodeInput) els.appPasscodeInput.value = '';
  els.settingsStatus.textContent = enabled
    ? 'Owner app lock passcode saved. Tap the lock icon anytime to lock.'
    : 'Extra app passcode cleared (@Ricksmer GitHub lock stays active).';
  els.settingsStatus.className = 'settings-status ok';
  if (els.savePasscodeBtn) els.savePasscodeBtn.textContent = enabled ? 'Update Lock' : 'Set Lock';
});
els.closeSettingsBtn.addEventListener('click', closeSettings);
els.saveSettingsBtn.addEventListener('click', saveSettings);
els.clearCacheBtn.addEventListener('click', () => {
  if (!confirm('Wipe your GitHub token, API keys, vault passphrase, cached chats, and local artifacts from this browser?')) return;
  Object.keys(localStorage)
    .filter((k) => k.startsWith('devconsole_'))
    .forEach((k) => localStorage.removeItem(k));
  state.token = '';
  state.gwSession = '';
  state.fastKey = '';
  state.vaultPass = '';
  state.artifacts = [];
  state.threads = [];
  state.messages = [];
  state.fastMessages = [];
  state.outbox = [];
  els.tokenInput.value = '';
  els.fastKeyInput.value = '';
  els.vaultPassInput.value = '';
  if (els.promptInput) {
    els.promptInput.value = '';
    resizePromptInput();
  }
  updateArtifactsBadge();
  renderThreads();
  renderMessages();
  els.settingsStatus.textContent = 'All tokens and local data wiped from this device.';
  els.settingsStatus.className = 'settings-status ok';
});

// Mode switchers (Ask / Plan / Agent)
function setMode(nextMode) {
  state.mode = nextMode;
  localStorage.setItem(STORAGE_KEYS.mode, nextMode);
  updateModeUi();
  updatePlaceholder();
}
els.modeAskBtn.addEventListener('click', () => setMode('ask'));
els.modePlanBtn.addEventListener('click', () => setMode('plan'));
els.modeAgentBtn.addEventListener('click', () => setMode('agent'));

els.toggleDirectLineBtn?.addEventListener('click', () => {
  state.directLineCollapsed = !state.directLineCollapsed;
  localStorage.setItem('devconsole_direct_collapsed', state.directLineCollapsed ? '1' : '0');
  applyDirectLineCollapse(true);
});
els.reorderDirectLineBtn?.addEventListener('click', () => {
  state.reorderDirectMode = !state.reorderDirectMode;
  if (state.reorderDirectMode && state.directLineCollapsed) {
    state.directLineCollapsed = false;
    localStorage.setItem('devconsole_direct_collapsed', '0');
  }
  renderRepoSelect();
});
els.toggleChatsBtn?.addEventListener('click', () => {
  state.chatsCollapsed = !state.chatsCollapsed;
  localStorage.setItem('devconsole_chats_collapsed', state.chatsCollapsed ? '1' : '0');
  applyChatsCollapse(true);
});
els.reorderChatsBtn?.addEventListener('click', () => {
  state.reorderChatsMode = !state.reorderChatsMode;
  if (state.reorderChatsMode && state.chatsCollapsed) {
    state.chatsCollapsed = false;
    localStorage.setItem('devconsole_chats_collapsed', '0');
  }
  renderThreads();
});
els.webSearchBtn?.addEventListener('click', () => {
  state.webSearchEnabled = !state.webSearchEnabled;
  localStorage.setItem('devconsole_web_search', state.webSearchEnabled ? '1' : '0');
  updateWebSearchBtnUi();
  showGaeoToast(
    state.webSearchEnabled ? 'Live Web ON' : 'Live Web OFF',
    state.webSearchEnabled
      ? 'GAEO can now search the web and scrape pasted URLs when online.'
      : 'Web search & URL scraping paused.'
  );
});
function closeTopbarMenu() {
  els.topbarActions?.classList.remove('open');
  els.topbarMoreBtn?.classList.remove('active');
  els.topbarMoreBtn?.setAttribute('aria-expanded', 'false');
}
els.topbarMoreBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = els.topbarActions?.classList.toggle('open');
  els.topbarMoreBtn.classList.toggle('active', Boolean(isOpen));
  els.topbarMoreBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
});
els.topbarActions?.addEventListener('click', () => {
  closeTopbarMenu();
});
document.addEventListener('click', (e) => {
  if (els.topbarActions?.classList.contains('open') && !els.topbarActions.contains(e.target) && e.target !== els.topbarMoreBtn) {
    closeTopbarMenu();
  }
});
els.copyChatBtn?.addEventListener('click', copyEntireChat);
els.notifyBtn?.addEventListener('click', toggleNotifications);
els.stopBtn?.addEventListener('click', () => stopOngoingPrompt({ keepQueue: true }));

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    document.title = BASE_DOC_TITLE;
    if (state.isGenerating) acquireWakeLock();
    if (state.activeAgentJob) pollActiveAgentJobOnce();
  }
});

// Artifacts link navigates to dedicated artifacts.html page
els.closeArtifactsBtn.addEventListener('click', closeArtifactsModal);
els.newArtifactBtn.addEventListener('click', () => {
  state.editingArtifactId = null;
  els.artifactNameInput.value = '';
  els.artifactContentInput.value = '';
  els.artifactEditor.classList.remove('hidden');
  els.artifactNameInput.focus();
});
els.cancelArtifactBtn.addEventListener('click', () => {
  els.artifactEditor.classList.add('hidden');
  state.editingArtifactId = null;
});
els.saveArtifactBtn.addEventListener('click', () => {
  const name = els.artifactNameInput.value.trim();
  const content = els.artifactContentInput.value;
  if (!name || !content.trim()) return;
  if (state.editingArtifactId) {
    const existing = state.artifacts.find((x) => x.id === state.editingArtifactId);
    if (existing) {
      existing.name = name;
      existing.content = content;
    }
  } else {
    state.artifacts.unshift({
      id: 'art-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name,
      content,
      enabled: true
    });
  }
  els.artifactEditor.classList.add('hidden');
  state.editingArtifactId = null;
  saveArtifacts();
});

els.artifactFileInput.addEventListener('change', async () => {
  const files = [...(els.artifactFileInput.files || [])];
  for (const file of files) {
    try {
      const content = await file.text();
      state.artifacts.unshift({
        id: 'art-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        name: file.name,
        content: content.slice(0, 80000),
        enabled: true
      });
    } catch { /* skip unreadable binary */ }
  }
  els.artifactFileInput.value = '';
  saveArtifacts();
});

selectUnifiedModel(state.model);
els.modelSelect?.addEventListener('change', () => {
  selectUnifiedModel(els.modelSelect.value);
  updateModeUi();
});
els.fastModelSelect?.addEventListener('change', () => {
  selectUnifiedModel(els.fastModelSelect.value);
  updateModeUi();
});
els.effortSelect?.addEventListener('change', () => {
  setThinkingEffort(els.effortSelect.value, { announce: true });
});
els.settingsEffortSwitch?.querySelectorAll('.effort-opt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setThinkingEffort(btn.dataset.effortChoice, { announce: false });
  });
});
els.refreshQuotaBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  syncAntigravityBridge({ force: true, quiet: false });
});
els.quotaBarWrap?.addEventListener('click', () => {
  const modelId = activeSelectedModelIdForQuota();
  if (isAntigravityBridgeProvider(modelId) && (!state.agBridgeUrl || !state.agBridgeToken)) {
    openSettings('Connect your Antigravity Bridge URL and token to stream real 5-hour & weekly quota.');
    document.querySelector('[data-settings-tab="ai"]')?.click();
  }
});
els.testBridgeBtn?.addEventListener('click', async () => {
  const urlVal = (els.agBridgeUrlInput?.value || '').trim().replace(/\/+$/, '');
  const tokVal = (els.agBridgeTokenInput?.value || '').trim();
  if (!urlVal || !tokVal) {
    els.settingsStatus.textContent = 'Enter both Bridge URL and GAEO_BRIDGE_TOKEN first.';
    els.settingsStatus.className = 'settings-status err';
    return;
  }
  els.testBridgeBtn.disabled = true;
  els.testBridgeBtn.textContent = 'Checking...';
  const res = await syncAntigravityBridge({ force: true, quiet: true, urlOverride: urlVal, tokenOverride: tokVal });
  els.testBridgeBtn.disabled = false;
  els.testBridgeBtn.textContent = 'Test & Sync Quota';
  if (res.ok) {
    els.settingsStatus.textContent = 'Connected to real Antigravity CLI — live models & quota synced.';
    els.settingsStatus.className = 'settings-status ok';
  } else {
    els.settingsStatus.textContent = res.error || 'Could not reach bridge.';
    els.settingsStatus.className = 'settings-status err';
  }
});

els.promptInput.addEventListener('input', () => {
  resizePromptInput();
  savePromptDraft();
});
els.promptInput.addEventListener('change', () => {
  savePromptDraft();
});
window.addEventListener('pagehide', () => savePromptDraft());
window.addEventListener('beforeunload', () => savePromptDraft());

els.promptInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !isMobileDevice()) {
    e.preventDefault();
    els.composerForm.requestSubmit();
  }
});

els.chatFileInput.addEventListener('change', async () => {
  await queueChatFiles(els.chatFileInput.files);
  els.chatFileInput.value = '';
});

els.promptInput.addEventListener('paste', async (e) => {
  const files = e.clipboardData?.files;
  if (files && files.length) {
    e.preventDefault();
    await queueChatFiles(files);
  }
});

els.composerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = els.promptInput.value;
  if (!text.trim() && !state.pendingAttachments.length) return;
  await sendPrompt(text, { fromComposer: true });
});

document.querySelectorAll('.quick-card').forEach((card) => {
  card.addEventListener('click', () => sendPrompt(card.dataset.prompt));
});

window.addEventListener('online', () => {
  updateNetworkUi();
  if (state.outbox.length) flushOutbox();
});
window.addEventListener('offline', updateNetworkUi);

// ---------- Create New Project Repository ----------

function buildBootstrapWorkflowYaml(repoName, ownerLogin) {
  const proj = projectDisplayName(`x/${repoName}`);
  return `name: GAEO Cloud Agent (${proj})

on:
  issues:
    types: [opened]
  issue_comment:
    types: [created]
  workflow_dispatch:
    inputs:
      prompt:
        description: 'Task for GAEO'
        required: true
        type: string
        default: 'Inspect this repository and summarize its current state.'
      model:
        description: 'OpenCode model'
        required: true
        type: choice
        options:
          - opencode/nemotron-3.5-super-vl-free
          - opencode/flint-40b-free
          - opencode/mimo-v2.6-flash-free
          - opencode/hy4-flash-free
        default: opencode/nemotron-3.5-super-vl-free

concurrency:
  group: gaeo-\${{ github.event.issue.number || github.event_name }}
  cancel-in-progress: false

jobs:
  opencode:
    if: |
      (github.event_name == 'workflow_dispatch' && github.actor == '${ownerLogin}') ||
      (github.event_name == 'issues' && github.actor == '${ownerLogin}' && (contains(github.event.issue.body, '/oc') || contains(github.event.issue.body, '/opencode'))) ||
      (github.event_name == 'issue_comment' && github.actor == '${ownerLogin}' && (contains(github.event.comment.body, '/oc') || contains(github.event.comment.body, '/opencode')))
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: write
      issues: write
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1
          token: \${{ secrets.GITHUB_TOKEN }}
      - name: Resolve task
        id: task
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          EVENT_NAME: \${{ github.event_name }}
          ISSUE_NUMBER: \${{ github.event.issue.number }}
          ISSUE_TITLE: \${{ github.event.issue.title }}
          ISSUE_BODY: \${{ github.event.issue.body }}
          COMMENT_BODY: \${{ github.event.comment.body }}
          MANUAL_PROMPT: \${{ inputs.prompt }}
          MANUAL_MODEL: \${{ inputs.model }}
          RUN_ID: \${{ github.run_id }}
        run: |
          set -euo pipefail
          DEFAULT_MODEL="opencode/nemotron-3.5-super-vl-free"
          MODEL="\${MANUAL_MODEL:-\$DEFAULT_MODEL}"
          ROLE="manager"
          TARGET_ISSUE="\${ISSUE_NUMBER:-}"
          BRANCH="ai/task-\${ISSUE_NUMBER:-\$RUN_ID}-\${RUN_ID}"
          TEXT="\${COMMENT_BODY:-\$ISSUE_BODY}"
          PICKED_MODEL=\$(printf '%s' "\$TEXT" | sed -nE 's/.*\\[model:((opencode|google|anthropic|openai)\\/[a-zA-Z0-9._-]+)\\].*/\\1/p' | head -n 1 || true)
          if [ -n "\$PICKED_MODEL" ]; then MODEL="\$PICKED_MODEL"; fi
          PICKED_ROLE=\$(printf '%s' "\$TEXT" | sed -nE 's/.*\\[role:(gaeo|manager)\\].*/\\1/p' | head -n 1 || true)
          if [ -n "\$PICKED_ROLE" ]; then ROLE="\$PICKED_ROLE"; fi
          CLEAN=\$(printf '%s' "\${TEXT:-\$MANUAL_PROMPT}" | sed -E 's/\\[model:[^]]+\\]//g; s/\\[role:[^]]+\\]//g; s/(^|[[:space:]])\\/(oc|opencode)([[:space:]]|\$)/\\1/g')
          if [ "\$ROLE" = "gaeo" ]; then
            PERSONA="You are GAEO, Ricksmer's personal AI assistant."
          else
            PERSONA="You are the ${proj} Manager, the dedicated floor boss for ${repoName}."
          fi
          PROMPT="\${PERSONA}

          Task:
          \${CLEAN}

          Instructions: Inspect files, make clean edits (never commit .env or secrets), and reply concisely in plain English."
          echo "model=\${MODEL}" >> "\$GITHUB_OUTPUT"
          echo "role=\${ROLE}" >> "\$GITHUB_OUTPUT"
          echo "issue=\${TARGET_ISSUE}" >> "\$GITHUB_OUTPUT"
          echo "branch=\${BRANCH}" >> "\$GITHUB_OUTPUT"
          { echo "prompt<<__EOF__"; echo "\$PROMPT"; echo "__EOF__"; } >> "\$GITHUB_OUTPUT"
      - uses: actions/cache@v4
        with:
          path: ~/.opencode
          key: opencode-bin-\${{ runner.os }}-v1
      - name: Install OpenCode
        run: |
          if [ ! -x "\$HOME/.opencode/bin/opencode" ]; then curl -fsSL https://opencode.ai/install | bash; fi
          echo "\$HOME/.opencode/bin" >> "\$GITHUB_PATH"
      - name: Run OpenCode
        env:
          OPENCODE_CONFIG_CONTENT: '{"autoupdate":false,"permission":{"edit":"allow","bash":"allow","webfetch":"allow","external_directory":"allow","doom_loop":"allow"}}'
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
          GOOGLE_GENERATIVE_AI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
          ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}
          OPENAI_API_KEY: \${{ secrets.OPENAI_API_KEY }}
          MODEL: \${{ steps.task.outputs.model }}
          PROMPT: \${{ steps.task.outputs.prompt }}
          BRANCH: \${{ steps.task.outputs.branch }}
        run: |
          set -euo pipefail
          git checkout -b "\$BRANCH"
          opencode run --model "\$MODEL" --format json --auto "\$PROMPT" > /tmp/oc.jsonl 2>/tmp/oc.err
          jq -Rr 'fromjson? | select(.type == "text") | (.part.text // .text // empty)' /tmp/oc.jsonl > /tmp/oc.txt || true
          if [ ! -s /tmp/oc.txt ]; then cat /tmp/oc.err > /tmp/oc.txt; fi
      - name: Commit, open PR, deploy live preview, and reply
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          CF_TOKEN: \${{ secrets.CLOUDFLARE_API_TOKEN }}
          CF_ACCOUNT: \${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          ISSUE_NUM: \${{ steps.task.outputs.issue }}
          BRANCH: \${{ steps.task.outputs.branch }}
          MODEL: \${{ steps.task.outputs.model }}
          ROLE: \${{ steps.task.outputs.role }}
        run: |
          set -euo pipefail
          git config user.name "gaeo-agent[bot]"
          git config user.email "gaeo-agent[bot]@users.noreply.github.com"
          PR_URL=""
          PREVIEW_URL=""
          if [ -n "\$(git status --porcelain)" ]; then
            git add -A
            git reset -- .env '**/.env' 2>/dev/null || true
            if [ -n "\$(git diff --cached --name-only)" ]; then
              git commit -m "feat(ai): update from GAEO\${ISSUE_NUM:+ (#\${ISSUE_NUM})}"
              git push -u origin "\$BRANCH"
              if [ -n "\$CF_TOKEN" ] && [ -n "\$CF_ACCOUNT" ]; then
                DEPLOY_DIR=""
                if [ -f package.json ]; then
                  (npm ci --no-audit --no-fund >/dev/null 2>&1 || npm install --no-audit --no-fund >/dev/null 2>&1) || true
                  npm run build >/dev/null 2>&1 || true
                  for d in dist build out public; do if [ -d "\$d" ] && [ -f "\$d/index.html" ]; then DEPLOY_DIR="\$d"; break; fi; done
                elif [ -f index.html ]; then
                  mkdir -p /tmp/site-preview
                  cp -r . /tmp/site-preview/ 2>/dev/null || true
                  rm -rf /tmp/site-preview/.git /tmp/site-preview/.github /tmp/site-preview/node_modules
                  DEPLOY_DIR="/tmp/site-preview"
                fi
                if [ -n "\$DEPLOY_DIR" ]; then
                  PROJ_SLUG="\$(echo '${repoName}-preview' | tr '[:upper:]_' '[:lower:]-' | sed 's/[^a-z0-9-]//g' | cut -c1-48)"
                  CLOUDFLARE_API_TOKEN="\$CF_TOKEN" CLOUDFLARE_ACCOUNT_ID="\$CF_ACCOUNT" npx --yes wrangler@3 pages project create "\$PROJ_SLUG" --production-branch main >/dev/null 2>&1 || true
                  DEPLOY_OUT=\$(CLOUDFLARE_API_TOKEN="\$CF_TOKEN" CLOUDFLARE_ACCOUNT_ID="\$CF_ACCOUNT" npx --yes wrangler@3 pages deploy "\$DEPLOY_DIR" --project-name "\$PROJ_SLUG" --branch "\$(echo "\$BRANCH" | tr '/_' '--' | cut -c1-48)" 2>&1 || true)
                  PREVIEW_URL=\$(printf '%s' "\$DEPLOY_OUT" | grep -Eo 'https://[a-zA-Z0-9.-]+\\.pages\\.dev' | head -n 1 || true)
                fi
              fi
              PR_BODY="Generated by GAEO (\`\${MODEL}\`)."
              if [ -n "\$PREVIEW_URL" ]; then
                PR_BODY="\${PR_BODY}

          **Live Preview:** \${PREVIEW_URL}"
              fi
              PR_URL=\$(gh pr create --base main --head "\$BRANCH" --title "GAEO: \${ISSUE_NUM:+Resolve #\${ISSUE_NUM}}" --body "\$PR_BODY")
            fi
          fi
          REPLY=\$(sed -E 's/\\x1B\\[[0-9;]*[[:alpha:]]//g' /tmp/oc.txt | tail -c 12000 || true)
          TITLE="GAEO"
          if [ "\$ROLE" = "manager" ]; then TITLE="${proj} Manager"; fi
          SUMMARY="[role:\${ROLE}]
          ### \${TITLE} (\`\${MODEL}\`)
          "
          if [ -n "\$PR_URL" ]; then SUMMARY="\${SUMMARY}
          **Pull Request created:** \${PR_URL}
          "; fi
          if [ -n "\$PREVIEW_URL" ]; then SUMMARY="\${SUMMARY}
          **Live Preview:** \${PREVIEW_URL}
          "; fi
          SUMMARY="\${SUMMARY}
          \${REPLY}"
          if [ -n "\$ISSUE_NUM" ]; then gh issue comment "\$ISSUE_NUM" --body "\$SUMMARY"; fi
`;
}

function openNewRepoModal(prefill = {}) {
  if (!state.token) {
    openSettings('Enter your GitHub token (with repo + workflow scopes) to create new repositories.');
    return;
  }
  els.newRepoNameInput.value = prefill.name || '';
  els.newRepoDescInput.value = prefill.description || '';
  els.newRepoVisibilitySelect.value = prefill.isPrivate === false ? 'public' : 'private';
  els.newRepoPromptInput.value = prefill.task || '';
  els.newRepoWorkflowCheck.checked = true;
  els.newRepoStatus.textContent = '';
  els.newRepoStatus.className = 'settings-status';
  openAnimatedModal(els.newRepoModal, { onClose: closeNewRepoModal });
  setTimeout(() => els.newRepoNameInput.focus(), 80);
}

function closeNewRepoModal() {
  closeAnimatedModal(els.newRepoModal);
}

async function createNewProjectRepo({ name, description = '', isPrivate = true, installWorkflow = true, initialTask = '' }) {
  if (!state.token) {
    openSettings('Enter your GitHub token to create repositories.');
    throw new Error('Missing GitHub token');
  }
  const cleanName = String(name || '').trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!cleanName) throw new Error('Enter a valid repository name.');

  const created = await ghFetch('/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name: cleanName,
      description: description || `Created by GAEO`,
      private: isPrivate,
      auto_init: true
    })
  });

  const fullName = created.full_name;
  const ownerLogin = created.owner?.login || fullName.split('/')[0];

  let workflowInstalled = false;
  let workflowWarning = '';
  if (installWorkflow) {
    await new Promise((r) => setTimeout(r, 1100));
    try {
      const yamlContent = buildBootstrapWorkflowYaml(cleanName, ownerLogin);
      const b64 = btoa(unescape(encodeURIComponent(yamlContent)));
      await ghFetch(`/repos/${fullName}/contents/.github/workflows/opencode.yml`, {
        method: 'PUT',
        body: JSON.stringify({
          message: 'ci: bootstrap GAEO cloud agent workflow',
          content: b64
        })
      });
      workflowInstalled = true;
    } catch (err) {
      workflowWarning = 'Repo created, but adding .github/workflows/opencode.yml needs the "workflow" scope checked on your GitHub token in Settings.';
    }
  }

  if (!state.repos.includes(fullName)) {
    state.repos = [...state.repos, fullName];
    saveJson(STORAGE_KEYS.repos, state.repos);
  }
  pushSyncedWorkspaceRepos();
  state.repoVisibility[fullName] = isPrivate;
  state.activeRepo = fullName;
  state.activeContact = `manager:${fullName}`;
  localStorage.setItem(STORAGE_KEYS.activeRepo, fullName);
  localStorage.setItem(STORAGE_KEYS.activeContact, state.activeContact);
  state.activeThread = null;
  state.messages = [];
  state.fastMessages = [];
  state.threads = [];

  renderRepoSelect();
  updatePreviewButton();
  loadArtifacts();
  updateModeUi();
  updatePlaceholder();
  await loadThreads();

  if (initialTask && initialTask.trim() && workflowInstalled) {
    state.mode = 'agent';
    localStorage.setItem(STORAGE_KEYS.mode, 'agent');
    updateModeUi();
    updatePlaceholder();
    await sendPrompt(initialTask.trim(), { repo: fullName, forceAgent: true, forceCloudRunner: true });
  }

  return { fullName, htmlUrl: created.html_url, workflowInstalled, workflowWarning };
}

els.openNewRepoBtn.addEventListener('click', () => { closeDrawer(); openNewRepoModal(); });
els.closeNewRepoBtn.addEventListener('click', closeNewRepoModal);
els.cancelNewRepoBtn.addEventListener('click', closeNewRepoModal);
els.createRepoSubmitBtn.addEventListener('click', async () => {
  const name = els.newRepoNameInput.value.trim();
  const description = els.newRepoDescInput.value.trim();
  const isPrivate = els.newRepoVisibilitySelect.value !== 'public';
  const initialTask = els.newRepoPromptInput.value.trim();
  const installWorkflow = els.newRepoWorkflowCheck.checked;

  if (!name) {
    els.newRepoStatus.textContent = 'Enter a repository name (e.g. study-timer).';
    els.newRepoStatus.className = 'settings-status err';
    return;
  }

  els.createRepoSubmitBtn.disabled = true;
  els.newRepoStatus.textContent = 'Creating repository on GitHub...';
  els.newRepoStatus.className = 'settings-status';
  try {
    const res = await createNewProjectRepo({ name, description, isPrivate, installWorkflow, initialTask });
    if (res.workflowWarning) {
      els.newRepoStatus.textContent = res.workflowWarning;
      els.newRepoStatus.className = 'settings-status ok';
      setTimeout(closeNewRepoModal, 3200);
    } else {
      els.newRepoStatus.textContent = `Created ${res.fullName} and wired up ${projectDisplayName(res.fullName)} Manager.`;
      els.newRepoStatus.className = 'settings-status ok';
      setTimeout(closeNewRepoModal, 900);
    }
  } catch (err) {
    els.newRepoStatus.textContent = `Error: ${err.message}`;
    els.newRepoStatus.className = 'settings-status err';
  } finally {
    els.createRepoSubmitBtn.disabled = false;
  }
});

els.openPreviewBtn.addEventListener('click', () => {
  const contact = activeContactInfo();
  const url = latestPreviewUrlInChat() || previewUrlForRepo(contact.repo);
  openPreviewModal(url, `${projectDisplayName(contact.repo)} · Preview`);
});
els.closePreviewBtn?.addEventListener('click', closePreviewModal);
els.previewModeDesktopBtn.addEventListener('click', () => {
  state.previewMode = 'desktop';
  applyPreviewScale();
});
els.previewModeMobileBtn.addEventListener('click', () => {
  state.previewMode = 'mobile';
  applyPreviewScale();
});
els.previewRefreshBtn?.addEventListener('click', () => {
  const repo = state.previewActiveRepo || activeContactInfo().repo || state.activeRepo;
  const u = (els.previewUrlBarInput?.value || previewUrlForRepo(repo) || '').trim();
  els.previewRefreshBtn.classList.remove('is-spinning');
  void els.previewRefreshBtn.offsetWidth;
  els.previewRefreshBtn.classList.add('is-spinning');
  setTimeout(() => els.previewRefreshBtn?.classList.remove('is-spinning'), 560);
  if (/^https?:\/\//i.test(u)) {
    loadPreviewUrl(u, { forceReload: true });
  }
});
els.previewGoBtn.addEventListener('click', () => {
  const u = els.previewUrlBarInput.value.trim();
  if (/^https?:\/\//i.test(u)) {
    const repo = state.previewActiveRepo || activeContactInfo().repo || state.activeRepo;
    state.previewUrls = { ...(state.previewUrls || {}), [repo]: u };
    saveJson(STORAGE_KEYS.previewUrls, state.previewUrls);
    pushSyncedWorkspaceRepos();
    loadPreviewUrl(u, { forceReload: true });
    updatePreviewButton();
    showGaeoToast('Preview Saved', `${projectDisplayName(repo)} URL updated.`);
  }
});
els.previewUrlBarInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    els.previewGoBtn?.click();
  }
});
let previewResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(previewResizeTimer);
  previewResizeTimer = setTimeout(applyPreviewScale, 120);
});

// ---------- Recommended Features / Ideas Catalog (12 Concise Upgrades) ----------

const RECOMMENDED_FEATURES = [
  { id: 'voice-prompt', cat: 'AI', title: 'Voice Prompt & Hands-Free Mode', desc: 'Dictate prompts on iPhone 15 with instant speech-to-text and auto-send.', prompt: 'Design and plan a Voice Prompt & Hands-Free dictation button in the GAEO composer using Web Speech API with mobile-safe permissions.' },
  { id: 'pr-diff-viewer', cat: 'Dev', title: 'In-App PR & Code Diff Reviewer', desc: 'Inspect side-by-side file diffs and approve or merge PRs without leaving GAEO.', prompt: 'Plan an in-app Pull Request diff reviewer modal for GAEO using GitHub Pull Requests API with syntax-highlighted hunks and 1-tap merge.' },
  { id: 'live-log-stream', cat: 'Dev', title: 'Live Build & Action Log Stream', desc: 'Tail GitHub Actions workflow runs and Antigravity command output in real time.', prompt: 'Plan a live build and workflow log viewer sheet in GAEO that streams active GitHub Actions step status and errors.' },
  { id: 'prompt-templates', cat: 'AI', title: 'Saved Prompt Templates', desc: 'Pin reusable 1-tap prompts for code audits, UI polish, and release checklists.', prompt: 'Plan a Saved Prompt Templates picker accessible from the composer with create, edit, and 1-tap insert support.' },
  { id: 'split-preview', cat: 'Mobile', title: 'Split-Screen Chat + Live Preview', desc: 'Pin Live Preview side-by-side next to chat on desktop and landscape screens.', prompt: 'Plan a resizable split-screen Desktop layout that docks Live Preview beside the GAEO chat stream.' },
  { id: 'quota-guard', cat: 'AI', title: 'Smart Quota Guard & Auto-Downgrade', desc: 'Warn below 15% 5h quota and optionally step effort down from High to Medium.', prompt: 'Plan a Smart Quota Guard that alerts when live Antigravity 5h quota drops below 15% and offers 1-tap effort downgrade.' },
  { id: 'branch-switcher', cat: 'Dev', title: 'Quick Branch Switcher & Cleanup', desc: 'Switch active repo branches, check ahead/behind commits, and prune merged branches.', prompt: 'Plan a quick Git Branch Switcher sheet for Floor Managers to inspect and switch active branches via GitHub API.' },
  { id: 'multi-model-ab', cat: 'AI', title: 'Side-by-Side Model Compare', desc: 'Run Neon and Claude on the same prompt and keep the stronger reply.', prompt: 'Plan a side-by-side model comparison mode in GAEO that sends a prompt to two selected models and lets the user keep one.' },
  { id: 'repo-tree-browser', cat: 'Dev', title: 'Repo File Tree & Quick Search', desc: 'Browse repository folders and open syntax-highlighted files right inside GAEO.', prompt: 'Plan a fast repository file tree drawer and fuzzy file search modal using the GitHub Git Trees API.' },
  { id: 'screenshot-markup', cat: 'Mobile', title: 'Screenshot Crop & Markup', desc: 'Highlight bugs with quick arrows or circles before attaching photos to chat.', prompt: 'Plan a lightweight canvas screenshot annotation sheet before uploading image attachments to GAEO chat.' },
  { id: 'daily-digest', cat: 'Sync', title: 'Morning Standup Digest', desc: 'Automated daily summary of open PRs, overnight commits, and failing checks.', prompt: 'Plan an automated Morning Standup Digest card summarizing open PRs, recent commits, and CI status across all configured repos.' },
  { id: 'passkey-unlock', cat: 'Sync', title: 'Face ID / Passkey Vault Unlock', desc: 'Unlock GAEO and your encrypted AI Keychain with iOS Face ID or Touch ID.', prompt: 'Plan WebAuthn / Passkey (Face ID & Touch ID) unlock integration for GAEO authGate and encrypted AI Keychain.' }
];

let activeIdeasCategory = 'all';

function renderRecommendedFeatures(cat = activeIdeasCategory) {
  if (!els.ideasCatalogBody) return;
  activeIdeasCategory = cat;
  els.ideasFilterRow?.querySelectorAll('[data-idea-cat]').forEach((btn) => {
    const act = btn.dataset.ideaCat === cat;
    btn.classList.toggle('active', act);
    btn.setAttribute('aria-selected', String(act));
  });
  const list = cat === 'all' ? RECOMMENDED_FEATURES : RECOMMENDED_FEATURES.filter((x) => x.cat === cat);
  els.ideasCatalogBody.innerHTML = `
    <div class="ideas-grid">
      ${list.map((item, idx) => `
        <article class="idea-card">
          <div class="idea-card-top">
            <h3 class="idea-title">${escapeHtml(item.title)}</h3>
            <span class="idea-cat-pill">${escapeHtml(item.cat)}</span>
          </div>
          <p class="idea-desc">${escapeHtml(item.desc)}</p>
          <div class="idea-foot">
            <button type="button" class="secondary-btn compact idea-plan-btn" data-idea-id="${escapeHtml(item.id)}">Plan with GAEO</button>
          </div>
        </article>
      `).join('')}
    </div>
  `;
  els.ideasCatalogBody.querySelectorAll('.idea-plan-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idea = RECOMMENDED_FEATURES.find((x) => x.id === btn.dataset.ideaId);
      if (!idea) return;
      closeIdeasModal();
      setMode('plan');
      els.promptInput.value = idea.prompt;
      resizePromptInput();
      savePromptDraft();
      els.promptInput.focus();
      showGaeoToast('Ready to Plan', `${idea.title} loaded into Plan mode.`);
    });
  });
}

function openIdeasModal() {
  renderRecommendedFeatures(activeIdeasCategory);
  openAnimatedModal(els.ideasModal, { onClose: closeIdeasModal });
}

function closeIdeasModal() {
  closeAnimatedModal(els.ideasModal);
}

els.openIdeasBtn?.addEventListener('click', () => { closeDrawer(); openIdeasModal(); });
els.closeIdeasBtn?.addEventListener('click', closeIdeasModal);
els.ideasFilterRow?.querySelectorAll('[data-idea-cat]').forEach((btn) => {
  btn.addEventListener('click', () => renderRecommendedFeatures(btn.dataset.ideaCat));
});

// ---------- Models Guide & Picker + GitHub Email Notification Mute ----------

function getDirectKeyKind() {
  const k = String(state.fastKey || '').trim().replace(/^["']|["']$/g, '');
  if (!k || /^(ghp_|github_pat_|gho_|ghu_)/i.test(k)) return 'none';
  if (/^gsk_/i.test(k)) return 'groq';
  if (/^AIza/i.test(k)) return 'gemini';
  return 'gemini';
}

function isModelConnected(modelId) {
  const m = normalizeAntigravityModelId(modelId);
  if (isCloudGatewayModel(m)) {
    return Boolean(String(state.gwSession || '').trim());
  }
  if (isCiRunnerModel(m)) {
    return Boolean(String(state.token || '').trim());
  }
  if (isAntigravityBridgeProvider(m)) {
    return Boolean(state.agBridgeUrl && state.agBridgeToken && (state.liveUsage?.ok || state.bridgeInfo?.ok));
  }
  if (isLocalOllamaProvider(m)) {
    return !isMobileDevice();
  }
  const keyKind = getDirectKeyKind();
  if (isGroqProvider(m)) return keyKind === 'groq';
  if (isGeminiProvider(m)) return keyKind === 'gemini';
  return keyKind !== 'none';
}

function getModelSectionStatus(sectionId) {
  if (sectionId === 'cloud-ai') {
    const online = Boolean(String(state.gwSession || '').trim());
    return {
      online,
      actionLabel: online ? '' : 'Unlock',
      actionKind: 'cloud-ai',
      offLabel: 'Unlock needed'
    };
  }
  if (sectionId === 'github-ci') {
    const online = Boolean(String(state.token || '').trim());
    return {
      online,
      actionLabel: online ? '' : 'Connect',
      actionKind: 'github-ci',
      offLabel: 'GitHub token needed'
    };
  }
  if (sectionId === 'direct-api') {
    const keyKind = getDirectKeyKind();
    const online = keyKind !== 'none';
    return {
      online,
      actionLabel: online ? 'Keys' : 'Connect',
      actionKind: 'direct-api',
      offLabel: 'API key needed'
    };
  }
  if (sectionId === 'vm-bridge') {
    const hasCfg = Boolean(state.agBridgeUrl && state.agBridgeToken);
    const online = hasCfg && Boolean(state.liveUsage?.ok || state.bridgeInfo?.ok);
    return {
      online,
      hasCfg,
      actionLabel: hasCfg ? 'Reconnect' : 'Connect',
      actionKind: 'vm-bridge',
      offLabel: hasCfg ? 'Offline · Reconnect' : 'Bridge not connected'
    };
  }
  return { online: false, actionLabel: 'Connect', actionKind: 'cloud-ai', offLabel: 'Not connected' };
}

function openSettingsForSection(sectionId, customMessage = '') {
  closeModelsModal();
  if (sectionId === 'github-ci') {
    openSettings(customMessage || 'Enter your GitHub token (or unlock with your GAEO password) to run GitHub Actions CI models.');
    document.querySelector('[data-settings-tab="github"]')?.click();
    setTimeout(() => els.tokenInput?.focus(), 160);
    return;
  }
  const msg = customMessage || (
    sectionId === 'vm-bridge'
      ? 'Enter your Antigravity Bridge URL and Token below, then tap Test & Sync or Save.'
      : (sectionId === 'direct-api'
        ? 'Enter a Gemini (AIza...) or Groq (gsk_...) API key below to activate direct cloud models.'
        : 'Enter your GAEO password below and tap Unlock & Fill to activate 24/7 Cloud AI.')
  );
  openSettings(msg);
  document.querySelector('[data-settings-tab="ai"]')?.click();
  if (sectionId === 'direct-api' || sectionId === 'vm-bridge') {
    const adv = document.querySelector('.advanced-ai-details');
    if (adv) adv.open = true;
    setTimeout(() => {
      const targetEl = sectionId === 'vm-bridge' ? els.agBridgeUrlInput : els.fastKeyInput;
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl?.focus();
    }, 180);
  } else {
    setTimeout(() => els.aiVaultPassQuickInput?.focus(), 160);
  }
}

function renderModelsGuide() {
  if (!els.modelsCatalogBody) return;
  const activeAgent = normalizeAntigravityModelId(state.model);
  const activeFast = state.fastProvider === 'gemini' ? 'gemini-3.5-flash-lite' : normalizeAntigravityModelId(state.fastProvider);
  const mobile = isMobileDevice();
  const visibleSections = MODEL_GUIDE_CATALOG.filter((section) => !(mobile && section.localOnly));

  const live = state.liveUsage;
  const liveBannerHtml = live?.ok && Array.isArray(live.groups) && live.groups.length
    ? `
      <div class="models-live-banner">
        <div class="models-live-head">
          <span class="models-live-title">Antigravity Live Plan Quota</span>
          <button type="button" id="modelsRefreshUsageBtn" class="pill-btn small">Refresh</button>
        </div>
        <div class="models-live-grid">
          ${live.groups.map((g) => {
      const b5 = g.buckets?.find((b) => b.window === '5h');
      const bw = g.buckets?.find((b) => b.window === 'weekly');
      const p5 = b5?.remaining_pct ?? 0;
      const pw = bw?.remaining_pct ?? 0;
      const r5 = formatResetCountdown(b5?.reset_time);
      const rw = formatResetCountdown(bw?.reset_time);
      return `
              <div class="models-live-card">
                <div class="models-live-group">${escapeHtml(g.name)}</div>
                <div class="model-card-quota-row"><span>5-Hour Limit${r5 ? ` · ${escapeHtml(r5)}` : ''}</span><span class="quota-bar-pct ${p5 <= 15 ? 'low' : (p5 <= 35 ? 'warn' : '')}">${p5}%</span></div>
                <div class="quota-bar-track"><div class="quota-bar-fill ${p5 <= 15 ? 'low' : (p5 <= 35 ? 'warn' : '')}" style="width:${p5}%"></div></div>
                <div class="model-card-quota-row" style="margin-top:4px;"><span>Weekly Limit${rw ? ` · ${escapeHtml(rw)}` : ''}</span><span class="quota-bar-pct ${pw <= 15 ? 'low' : (pw <= 35 ? 'warn' : '')}">${pw}%</span></div>
                <div class="quota-bar-track"><div class="quota-bar-fill ${pw <= 15 ? 'low' : (pw <= 35 ? 'warn' : '')}" style="width:${pw}%"></div></div>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `
    : `
      <div class="models-live-banner ${state.gwSession ? '' : 'muted-banner'}">
        <div class="models-live-head">
          <span class="models-live-title">GAEO Cloud AI · 24/7 Serverless</span>
          <button type="button" id="modelsOpenBridgeBtn" class="pill-btn small">${state.gwSession ? 'Active' : 'Unlock'}</button>
        </div>
        <div class="models-live-sub">${state.gwSession
      ? 'Connected to your private Cloudflare Edge Gateway — all 6 Cloud AI models &amp; GitHub Actions CI run 24/7 with zero PC needed.'
      : 'Enter your GAEO password in Settings → AI to activate 24/7 Cloud AI with zero PC needed.'}</div>
      </div>
    `;

  const effortControlHtml = `
    <div class="models-effort-bar">
      <div class="models-effort-meta">
        <span class="models-live-title">Thinking Effort</span>
        <span class="models-effort-hint">Controls depth &amp; 5h quota burn (${escapeHtml(effortFullLabel(state.thinkingEffort))})</span>
      </div>
      <div class="effort-switch" role="group" aria-label="Select thinking effort">
        ${['low', 'medium', 'high', 'xhigh'].map((lvl) => `
          <button type="button" class="effort-opt-btn ${state.thinkingEffort === lvl ? 'active' : ''}" data-guide-effort="${lvl}" aria-pressed="${state.thinkingEffort === lvl}">
            ${lvl === 'xhigh' ? 'Extra High' : effortFullLabel(lvl)}
          </button>
        `).join('')}
      </div>
    </div>
  `;

  els.modelsCatalogBody.innerHTML = liveBannerHtml + effortControlHtml + visibleSections.map((section) => {
    const secStatus = getModelSectionStatus(section.id);
    const statusDotTitle = secStatus.online ? `${section.title}: Connected` : `${section.title}: Not connected`;
    const subgroups = Array.isArray(section.subgroups) && section.subgroups.length
      ? section.subgroups
      : [{ id: section.id, title: '', items: section.items || [] }];
    const totalCount = subgroups.reduce((acc, sg) => acc + (sg.items?.length || 0), 0);

    const renderQuotaRow = (label, pct, title, isOff = false) => {
      if (isOff) {
        return `
          <div class="model-card-quota-mini is-disconnected" title="${escapeHtml(title || label)}">
            <span class="mini-quota-label">${escapeHtml(label)}</span>
            <div class="mini-quota-track" aria-hidden="true">
              <div class="mini-quota-fill is-off" style="width: 0%;"></div>
            </div>
            <span class="mini-quota-pct is-off">—</span>
          </div>
        `;
      }
      const cls = pct <= 15 ? 'low' : (pct <= 35 ? 'warn' : '');
      return `
        <div class="model-card-quota-mini" title="${escapeHtml(title || `${label}: ${pct}%`)}">
          <span class="mini-quota-label">${escapeHtml(label)}</span>
          <div class="mini-quota-track" aria-hidden="true">
            <div class="mini-quota-fill ${cls}" style="width: ${pct}%;"></div>
          </div>
          <span class="mini-quota-pct ${cls}">${pct}%</span>
        </div>
      `;
    };

    const subgroupsHtml = subgroups.map((sg) => {
      const sgLive = sg.liveGroupMatch && secStatus.online
        ? getLiveUsageForModel(sg.liveGroupMatch === 'claude' ? 'agy/claude-opus-5-5' : 'agy/gemini-4-neon')
        : null;
      const sgKeyConnected = sg.providerKey
        ? getDirectKeyKind() === sg.providerKey
        : secStatus.online;

      let sgQuotaSummaryHtml = '';
      if (sgLive && (sgLive.fiveHour || sgLive.weekly)) {
        const b5 = sgLive.fiveHour;
        const bw = sgLive.weekly;
        const p5 = b5?.remaining_pct;
        const pw = bw?.remaining_pct;
        const r5 = formatResetCountdown(b5?.reset_time);
        const rw = formatResetCountdown(bw?.reset_time);
        sgQuotaSummaryHtml = `
          <div class="models-subgroup-quota">
            ${pw != null ? renderQuotaRow(`Weekly${rw ? ` · ${rw}` : ''}`, pw, `Shared ${sg.title} weekly limit: ${pw}% left${rw ? ` (resets in ${rw})` : ''}`) : ''}
            ${p5 != null ? renderQuotaRow(`5h${r5 ? ` · ${r5}` : ''}`, p5, `Shared ${sg.title} 5-hour limit: ${p5}% left${r5 ? ` (resets in ${r5})` : ''}`) : ''}
          </div>
        `;
      }

      const sgDotHtml = sg.providerKey || sg.liveGroupMatch
        ? `<span class="models-sub-ball ${sgKeyConnected ? 'is-online' : 'is-offline'}" title="${sgKeyConnected ? 'Active' : 'Not connected'}"></span>`
        : '';

      return `
        <div class="models-subgroup" data-model-subgroup="${escapeHtml(sg.id || '')}">
          ${sg.title ? `
            <div class="models-subgroup-head">
              <div class="models-subgroup-title-row">
                ${sgDotHtml}
                <span class="models-subgroup-title">${escapeHtml(sg.title)}</span>
                <span class="models-subgroup-count">${sg.items.length}</span>
              </div>
              ${sgQuotaSummaryHtml}
            </div>
          ` : ''}
          <div class="models-grid">
            ${sg.items.map((m) => {
      const isActive = activeComposerModelId() === m.id;
      const connected = isModelConnected(m.id);
      const modeTag = 'Ask · Plan · Agent · Low–XHigh';
      const isAgyCard = isAntigravityBridgeProvider(m.id);
      const liveU = isAgyCard && connected ? getLiveUsageForModel(m.id) : null;
      let quotaHtml = '';
      if (connected) {
        if (liveU && (liveU.fiveHour?.remaining_pct != null || liveU.weekly?.remaining_pct != null)) {
          const p5 = liveU.fiveHour?.remaining_pct;
          const pw = liveU.weekly?.remaining_pct;
          const r5 = formatResetCountdown(liveU.fiveHour?.reset_time);
          const rw = formatResetCountdown(liveU.weekly?.reset_time);
          quotaHtml = `
            <div class="model-card-quota-stack">
              ${pw != null ? renderQuotaRow(`Wk${rw ? ` · ${rw}` : ''}`, pw, `Weekly limit: ${pw}% left${rw ? ` · Resets in ${rw}` : ''}`) : ''}
              ${p5 != null ? renderQuotaRow(`5h${r5 ? ` · ${r5}` : ''}`, p5, `5-hour limit: ${p5}% left${r5 ? ` · Resets in ${r5}` : ''}`) : ''}
            </div>
          `;
        } else {
          const localU = getLocalSessionQuota(m.id);
          quotaHtml = `
            <div class="model-card-quota-stack">
              ${renderQuotaRow(`Day · ${formatCompactTokens(localU.remaining)}`, localU.pct, `Daily est.: ${localU.remaining.toLocaleString()} / ${localU.limit.toLocaleString()} tokens left`)}
              ${renderQuotaRow(`Wk · ${formatCompactTokens(localU.weeklyRemaining)}`, localU.weeklyPct, `Weekly est.: ${localU.weeklyRemaining.toLocaleString()} / ${localU.weeklyLimit.toLocaleString()} tokens left`)}
            </div>
          `;
        }
      } else {
        const needHint = isGroqProvider(m.id)
          ? 'Groq key needed'
          : (isGeminiProvider(m.id)
            ? 'Gemini key needed'
            : secStatus.offLabel);
        quotaHtml = `<div class="model-card-quota-stack">${renderQuotaRow(needHint, 0, needHint, true)}</div>`;
      }
      const cardBtnHtml = connected
        ? `<button type="button" class="${isActive ? 'secondary-btn' : 'primary-btn'} compact pick-guide-model-btn" data-m-kind="${m.kind}" data-m-id="${escapeHtml(m.id)}">${isActive ? 'Selected' : 'Use'}</button>`
        : `<button type="button" class="secondary-btn compact connect-guide-model-btn" data-connect-sec="${escapeHtml(section.id)}" data-connect-model="${escapeHtml(m.id)}">${section.id === 'direct-api' ? 'Add Key' : (section.id === 'cloud-ai' ? 'Unlock' : 'Connect')}</button>`;
      return `
              <div class="model-guide-card ${isActive ? 'active-model' : ''} ${connected ? '' : 'is-offline-card'}">
                <div class="model-card-top">
                  <span class="model-card-name">${escapeHtml(m.name)}</span>
                  <span class="model-tier-pill ${m.tierCls}">${escapeHtml(m.tier)}</span>
                </div>
                <div class="model-card-desc">${escapeHtml(m.desc)}</div>
                ${quotaHtml}
                <div class="model-card-foot">
                  <span class="model-card-mode">${modeTag}</span>
                  ${cardBtnHtml}
                </div>
              </div>
            `;
    }).join('')}
          </div>
        </div>
      `;
    }).join('');

    return `
    <section class="models-section-group ${escapeHtml(section.accent || '')} ${secStatus.online ? 'is-online' : 'is-inactive'}" data-model-section="${escapeHtml(section.id || '')}" data-section-online="${secStatus.online ? 'true' : 'false'}">
      <div class="models-section-header">
        <div class="models-section-title-wrap">
          <div class="models-section-title-row">
            <h3 class="models-section-title">${escapeHtml(section.title || section.group)}</h3>
            <span class="models-section-count">${totalCount}</span>
          </div>
          ${section.sub ? `<div class="models-section-sub">${escapeHtml(section.sub)}</div>` : ''}
        </div>
        <div class="models-sec-right">
          ${secStatus.actionLabel ? `<button type="button" class="models-sec-action-btn" data-sec-connect="${escapeHtml(section.id)}">${escapeHtml(secStatus.actionLabel)}</button>` : ''}
          ${section.badge ? `<span class="models-section-badge">${escapeHtml(section.badge)}</span>` : ''}
          <span class="models-status-ball ${secStatus.online ? 'is-online' : 'is-offline'}" title="${escapeHtml(statusDotTitle)}" aria-label="${escapeHtml(statusDotTitle)}"></span>
        </div>
      </div>
      <div class="models-subgroups-wrap">${subgroupsHtml}</div>
    </section>
  `;
  }).join('');

  els.modelsCatalogBody.querySelector('#modelsRefreshUsageBtn')?.addEventListener('click', () => {
    syncAntigravityBridge({ force: true, quiet: false });
  });
  els.modelsCatalogBody.querySelector('#modelsOpenBridgeBtn')?.addEventListener('click', () => {
    if (state.gwSession) {
      showGaeoToast('GAEO Cloud AI Active', '24/7 Cloudflare Edge Gateway connected — zero PC needed.');
    } else {
      openSettingsForSection('cloud-ai');
    }
  });
  els.modelsCatalogBody.querySelectorAll('[data-sec-connect]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const secId = btn.dataset.secConnect;
      if (secId === 'vm-bridge' && state.agBridgeUrl && state.agBridgeToken) {
        btn.disabled = true;
        btn.textContent = 'Syncing...';
        const res = await syncAntigravityBridge({ force: true, quiet: false });
        if (!res?.ok) {
          openSettingsForSection('vm-bridge', res?.error || 'Bridge unreachable — verify your Cloud VM URL and Token below.');
        }
        return;
      }
      openSettingsForSection(secId);
    });
  });
  els.modelsCatalogBody.querySelectorAll('.connect-guide-model-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const secId = btn.dataset.connectSec;
      const mId = btn.dataset.connectModel;
      if (secId === 'vm-bridge' && state.agBridgeUrl && state.agBridgeToken) {
        btn.disabled = true;
        btn.textContent = 'Syncing...';
        const res = await syncAntigravityBridge({ force: true, quiet: false });
        if (res?.ok) return;
        openSettingsForSection('vm-bridge', res?.error || 'Bridge unreachable — check your Bridge URL & Token below.');
        return;
      }
      const msg = isGroqProvider(mId)
        ? 'Paste your Groq API key (gsk_...) below to activate Groq models.'
        : (isGeminiProvider(mId) ? 'Paste your Gemini API key (AIza...) below to activate Gemini API models.' : '');
      openSettingsForSection(secId, msg);
    });
  });
  els.modelsCatalogBody.querySelectorAll('[data-guide-effort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setThinkingEffort(btn.dataset.guideEffort, { announce: false });
      renderModelsGuide();
    });
  });

  els.modelsCatalogBody.querySelectorAll('.pick-guide-model-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.mId;
      selectUnifiedModel(id);
      updateModeUi();
      updatePlaceholder();
      renderModelsGuide();
      setTimeout(closeModelsModal, 220);
    });
  });
}

function openModelsModal() {
  renderModelsGuide();
  openAnimatedModal(els.modelsModal, { onClose: closeModelsModal });
}

function closeModelsModal() {
  closeAnimatedModal(els.modelsModal);
}

async function muteGitHubRepoEmails({ silent = false } = {}) {
  if (!state.token || !navigator.onLine) {
    if (!silent) {
      els.settingsStatus.textContent = 'Connect GitHub first to mute repo email notifications.';
      els.settingsStatus.className = 'settings-status err';
    }
    return;
  }
  const reposToMute = [...new Set([...state.repos, state.syncRepo].filter(Boolean))];
  let muted = 0;
  for (const repo of reposToMute) {
    try {
      await ghFetch(`/repos/${repo}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({ subscribed: false, ignored: true })
      });
      muted++;
    } catch { /* token may not have notifications scope */ }
  }
  if (!silent && els.settingsStatus) {
    if (muted > 0) {
      els.settingsStatus.textContent = `Muted GitHub email notifications on ${muted} repo(s).`;
      els.settingsStatus.className = 'settings-status ok';
    } else {
      els.settingsStatus.textContent = 'Tap GitHub Settings next to this button to uncheck Email notifications (token needs notifications scope).';
      els.settingsStatus.className = 'settings-status err';
    }
  }
}

els.openModelsBtn?.addEventListener('click', openModelsModal);
els.closeModelsBtn?.addEventListener('click', closeModelsModal);
els.muteEmailsBtn?.addEventListener('click', () => muteGitHubRepoEmails({ silent: false }));

// Attach drag-to-dismiss gestures & sliding segmented controls
attachLeftDrawerGesture({
  drawer: els.sidebar,
  backdrop: els.drawerBackdrop,
  isOpen: () => els.sidebar.classList.contains('open'),
  onOpen: openDrawer,
  onClose: closeDrawer
});
attachModalDragDismiss(els.settingsModal, closeSettings);
attachModalDragDismiss(els.modelsModal, closeModelsModal);
attachModalDragDismiss(els.ideasModal, closeIdeasModal);
attachModalDragDismiss(els.newRepoModal, closeNewRepoModal);
attachModalDragDismiss(els.artifactsModal, closeArtifactsModal);
attachModalDragDismiss(els.previewModal, closePreviewModal);
attachToastSwipeDismiss(els.gaeoToast, hideGaeoToast);
initSegmentedControl(document.querySelector('.mode-switch'), '.mode-btn');
initSegmentedControl(document.querySelector('.settings-tabs'), '.settings-tab');

// One-time migration off DeepSeek default to Nemotron 3.5 Super
if (!localStorage.getItem('devconsole_migrated_model_v3')) {
  if (state.model === 'opencode/deepseek-v4.1-flash-free') {
    state.model = 'opencode/nemotron-3.5-super-vl-free';
    localStorage.setItem(STORAGE_KEYS.model, state.model);
    if (els.modelSelect) els.modelSelect.value = state.model;
  }
  if (state.fastProvider === 'gemini') {
    state.fastProvider = 'gemini-4-hydrogen';
    localStorage.setItem(STORAGE_KEYS.fastProvider, state.fastProvider);
  }
  localStorage.setItem('devconsole_migrated_model_v3', '1');
}

// Auto-mute repo email notifications once when connected so GAEO chats stop spamming Gmail
if (state.token && navigator.onLine && !localStorage.getItem('devconsole_muted_emails_v1')) {
  localStorage.setItem('devconsole_muted_emails_v1', '1');
  muteGitHubRepoEmails({ silent: true });
}

// Ensure all default projects (Klaro, GITutor, GAEO App) exist in Direct Line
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

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { });
}

if (els.savePasscodeBtn) {
  els.savePasscodeBtn.textContent = hasAppPasscode() ? 'Update Lock' : 'Set Lock';
}
// Migrate GITutor & Klaro preview URLs to live Render deployments if still pointing to placeholder pages.dev
if (state.previewUrls && (!state.previewUrls['Ricksmer/gitutor-agent'] || /gitutor-preview\.pages\.dev/i.test(state.previewUrls['Ricksmer/gitutor-agent']))) {
  state.previewUrls['Ricksmer/gitutor-agent'] = 'https://gitutor.onrender.com';
  saveJson(STORAGE_KEYS.previewUrls, state.previewUrls);
}
if (state.previewUrls && (!state.previewUrls['Ricksmer/Klaro-Cabatingan-Ricksmer-G1'] || /klaro-preview\.pages\.dev/i.test(state.previewUrls['Ricksmer/Klaro-Cabatingan-Ricksmer-G1']))) {
  state.previewUrls['Ricksmer/Klaro-Cabatingan-Ricksmer-G1'] = 'https://klaro-u2ud.onrender.com/';
  saveJson(STORAGE_KEYS.previewUrls, state.previewUrls);
}
// One-time v62 cloud-first migration: switch off local Ollama or unconfigured VM bridge to 24/7 GAEO Cloud AI
if (!localStorage.getItem('devconsole_migrated_cf_v62')) {
  if (isLocalOllamaProvider(state.model) || (isAntigravityBridgeProvider(state.model) && !state.agBridgeUrl)) {
    selectUnifiedModel('cf/gemma-4-26b');
  }
  localStorage.setItem('devconsole_migrated_cf_v62', '1');
}
// One-time v63 migration: also switch legacy direct Gemini/Groq selections (with no API key) to 24/7 GAEO Cloud AI
if (!localStorage.getItem('devconsole_migrated_cf_v63')) {
  if (!isCloudGatewayModel(state.model) && !isCiRunnerModel(state.model) && !hasDirectLlmConfigured(state.model)) {
    selectUnifiedModel('cf/gemma-4-26b');
  }
  localStorage.setItem('devconsole_migrated_cf_v63', '1');
}

// ---------- 5-Hour Repeating Quota Reset Alert Timer ----------

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const RESET_TIMER_KEY = 'devconsole_5h_reset_v1';
const DEFAULT_ANCHOR_RESET_MS = new Date('2026-12-02T06:10:00+08:00').getTime();

function loadResetTimerState() {
  const saved = loadJson(RESET_TIMER_KEY, null);
  if (saved && typeof saved.nextResetAt === 'number') return saved;
  // Pre-seed to Ricksmer's current 4h 45m reset window (rolling forward by 5h if already past)
  let next = DEFAULT_ANCHOR_RESET_MS;
  const now = Date.now();
  while (next <= now) next += FIVE_HOURS_MS;
  const init = { enabled: true, nextResetAt: next };
  saveJson(RESET_TIMER_KEY, init);
  return init;
}

let resetTimerState = loadResetTimerState();

function formatDurationHm(ms) {
  const clamped = Math.max(0, ms);
  const totalMins = Math.ceil(clamped / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getResetTimerShortLabel() {
  if (!resetTimerState?.enabled || !resetTimerState.nextResetAt) return '';
  return formatDurationHm(resetTimerState.nextResetAt - Date.now());
}

function updateResetTimerUi() {
  const on = Boolean(resetTimerState?.enabled && resetTimerState.nextResetAt);
  if (els.resetTimerCountdownChip) {
    els.resetTimerCountdownChip.textContent = on ? `In ${getResetTimerShortLabel()}` : 'Off';
    els.resetTimerCountdownChip.classList.toggle('active-chip', on);
  }
  if (els.stopResetTimerBtn) {
    els.stopResetTimerBtn.classList.toggle('hidden', !on);
  }
  if (els.resetTimerHint) {
    if (on) {
      const nextStr = new Date(resetTimerState.nextResetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      els.resetTimerHint.textContent = `Next reset alert at ${nextStr} (repeats every 5 hours).`;
    } else {
      els.resetTimerHint.textContent = 'Notifies you when your 5-hour Pro quota resets, then repeats every 5 hours.';
    }
  }
  updateQuotaBarUi();
}

function tickResetTimer() {
  if (!resetTimerState?.enabled || !resetTimerState.nextResetAt) return;
  const now = Date.now();
  if (now >= resetTimerState.nextResetAt) {
    // Advance in 5-hour steps until next future boundary
    let next = resetTimerState.nextResetAt;
    while (next <= now) next += FIVE_HOURS_MS;
    resetTimerState.nextResetAt = next;
    saveJson(RESET_TIMER_KEY, resetTimerState);
    const nextStr = new Date(next).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    notifyTaskFinished(
      '5-Hour Limit Reset',
      `Your 5-hour model quota just refreshed! Next reset at ${nextStr}.`,
      { forceOsNotify: true, alwaysToast: true, tag: 'gaeo-5h-reset' }
    );
  }
  updateResetTimerUi();
}

els.saveResetTimerBtn?.addEventListener('click', async () => {
  const h = Math.max(0, Math.min(5, Number(els.resetHoursInput?.value || 0)));
  const m = Math.max(0, Math.min(59, Number(els.resetMinsInput?.value || 0)));
  const totalMs = (h * 60 + m) * 60 * 1000;
  const nextResetAt = Date.now() + (totalMs > 0 ? totalMs : FIVE_HOURS_MS);
  resetTimerState = { enabled: true, nextResetAt };
  saveJson(RESET_TIMER_KEY, resetTimerState);
  if (!state.notifyEnabled && ('Notification' in window) && Notification.permission !== 'denied') {
    await toggleNotifications();
  }
  updateResetTimerUi();
  const nextStr = new Date(nextResetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  showGaeoToast('5-Hour Reset Alert Set', `Next alert at ${nextStr}, repeating every 5 hours.`);
});

els.stopResetTimerBtn?.addEventListener('click', () => {
  resetTimerState = { enabled: false, nextResetAt: null };
  saveJson(RESET_TIMER_KEY, resetTimerState);
  updateResetTimerUi();
  showGaeoToast('5-Hour Alert Paused', 'You can restart it anytime in Settings → AI.');
});

setInterval(tickResetTimer, 15000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    savePromptDraft();
  } else {
    tickResetTimer();
  }
});

initThemeSystem();
initSegmentedControl(document.getElementById('themeSwitch'), '.theme-opt-btn');
initSegmentedControl(document.getElementById('settingsEffortSwitch'), '.effort-opt-btn');
enforceOwnerGate();
syncMobileModelVisibility();
updateNotifyUi();
updateResetTimerUi();
updateBridgeStatusUi();
renderRepoSelect();
updatePreviewButton();
loadArtifacts();
pullSyncedArtifacts();
updateModeUi();
updatePlaceholder();
restorePromptDraft();
updateNetworkUi();
loadThreads();
if (!state.gwSession && state.vaultPass && navigator.onLine) {
  ensureGatewaySessionAuto().then((ok) => {
    if (ok) updateModeUi();
  });
}
if (state.agBridgeUrl && state.agBridgeToken && navigator.onLine) {
  syncAntigravityBridge({ force: false, quiet: true });
}
if (!state.token) {
  openSettings();
}
