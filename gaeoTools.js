import { bytesToBase64, base64ToBytes } from './vaultCrypto.js?v=41';

const READ_ONLY_TOOLS = new Set([
  'web_search',
  'scrape_url',
  'list_my_repos',
  'get_repo_info',
  'list_branches',
  'get_repo_tree',
  'read_file',
  'search_code',
  'list_pull_requests',
  'list_issues'
]);

const SENSITIVE_PATH_RE = /(^|\/)(\.env(\..+)?|id_rsa|id_ed25519|.*\.(pem|key|p12|pfx))$/i;

function utf8ToBase64(str) {
  return bytesToBase64(new TextEncoder().encode(String(str ?? '')));
}

function base64ToUtf8(b64) {
  return new TextDecoder('utf-8', { fatal: false }).decode(base64ToBytes(b64));
}

function encodeRepoPath(filePath) {
  return String(filePath || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

function normalizeRepoSlug(raw) {
  let s = String(raw || '').trim();
  s = s.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = s.split('/').filter(Boolean);
  if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
  return parts[0] || '';
}

function parseJsonLoose(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // Strip trailing commas before } or ] as a fallback for small models
    const noTrailing = cleaned.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(noTrailing);
  }
}

export function extractToolCalls(text) {
  const src = String(text || '');
  const calls = [];
  const re = /<gaeo_tool>\s*([\s\S]*?)\s*<\/gaeo_tool>/gi;
  let m;
  while ((m = re.exec(src)) !== null) {
    try {
      const parsed = parseJsonLoose(m[1]);
      if (parsed && typeof parsed.tool === 'string' && parsed.tool.trim()) {
        calls.push({
          tool: parsed.tool.trim(),
          args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {}
        });
      }
    } catch {
      /* ignore malformed block */
    }
  }
  return calls;
}

export function stripToolProtocol(text) {
  return String(text || '')
    .replace(/<gaeo_tool>[\s\S]*?<\/gaeo_tool>/gi, '')
    .replace(/<gaeo_tool_result>[\s\S]*?<\/gaeo_tool_result>/gi, '')
    .trim();
}

export function buildToolsSystemPrompt({ allowWrite = true, activeRepo = '', workspaceRepos = [], ownerHint = 'Ricksmer' }) {
  const repoListStr = workspaceRepos.length ? workspaceRepos.join(', ') : '(none yet)';

  const readToolsDoc = [
    '- web_search: {"query":"search query","limit":6} -> Search the live web (general web + Google News + Wikipedia) and return real titles, URLs, and snippets. Use for current events, documentation, pricing, troubleshooting, or general factual lookups.',
    '- scrape_url: {"url":"https://...","max_chars":8000} -> Fetch and scrape readable text, title, description, and links from any public web page or documentation URL.',
    '- list_my_repos: {"query":"optional search filter","limit":30} -> List all GitHub repos accessible by your token (public & private) and show which are already in GAEO workspace.',
    '- get_repo_info: {"repo":"owner/repo or short-name"} -> Get metadata (default branch, visibility, description, open issues/PRs).',
    '- list_branches: {"repo":"owner/repo"} -> List branches and HEAD commit SHAs.',
    '- get_repo_tree: {"repo":"owner/repo","path":"","branch":"","recursive":false} -> List directory contents or full recursive file tree.',
    '- read_file: {"repo":"owner/repo","path":"src/app.js","branch":"","start_line":1,"end_line":250} -> Read a remote file with line numbers.',
    '- search_code: {"repo":"owner/repo","query":"search term"} -> Search code inside a remote GitHub repository.',
    '- list_pull_requests: {"repo":"owner/repo","state":"open"} -> List pull requests.',
    '- list_issues: {"repo":"owner/repo","state":"open"} -> List issues/threads.'
  ].join('\n');

  const writeToolsDoc = [
    '- add_project_repo: {"repo":"slopmaxxx or owner/repo","install_workflow":true,"switch_to":false,"preview_url":""} -> Resolve an existing GitHub repo, add it to GAEO Direct Line projects, and optionally install .github/workflows/opencode.yml.',
    '- remove_project_repo: {"repo":"owner/repo"} -> Remove a project from GAEO sidebar (does NOT delete the repo on GitHub).',
    '- switch_project: {"repo":"owner/repo or gaeo"} -> Switch active chat workspace to GAEO or a project manager.',
    '- create_repo: {"name":"repo-slug","description":"Short description","private":true,"install_workflow":true,"initial_task":""} -> Create a brand-new remote GitHub repository, install GAEO workflow, and add it as a project.',
    '- create_branch: {"repo":"owner/repo","branch":"feat/my-change","from_branch":""} -> Create a new branch from from_branch (or default branch).',
    '- write_file: {"repo":"owner/repo","path":"path/to/file.ext","content":"full file content","message":"commit message","branch":""} -> Create or overwrite a file directly on a remote GitHub repo.',
    '- patch_file: {"repo":"owner/repo","path":"path/to/file.ext","find":"exact existing text","replace":"replacement text","message":"commit message","branch":""} -> Edit an existing remote file cleanly by replacing an exact target snippet.',
    '- delete_file: {"repo":"owner/repo","path":"path/to/file.ext","message":"commit message","branch":""} -> Delete a file from a remote GitHub repo.',
    '- create_pull_request: {"repo":"owner/repo","title":"PR title","head":"feat/branch","base":"","body":"PR summary"} -> Open a GitHub Pull Request.',
    '- merge_pull_request: {"repo":"owner/repo","pull_number":12,"merge_method":"squash"} -> Merge an open PR.',
    '- create_issue: {"repo":"owner/repo","title":"Issue title","body":"Details","labels":[]} -> Create an issue on a remote repo.',
    '- comment_issue: {"repo":"owner/repo","issue_number":5,"body":"Comment text"} -> Post a comment on an issue or PR.',
    '- dispatch_cloud_agent: {"repo":"owner/repo","task":"Detailed coding task needing build/tests/shell"} -> Delegate heavy multi-file builds or test runs to the repo GitHub Actions OpenCode runner.'
  ].join('\n');

  return [
    '=== AUTONOMOUS GITHUB & WORKSPACE TOOLS ===',
    `Current GAEO workspace projects: ${repoListStr}`,
    `Active repo context: ${activeRepo || '(none)'} | GitHub owner: ${ownerHint}`,
    allowWrite
      ? 'You have FULL AUTONOMY to inspect, add, edit, branch, commit, open/merge PRs, and create remote GitHub repositories directly. DO NOT say "I cannot edit files" or "please add it manually in Settings" when you have a tool for it — EXECUTE the tool immediately!'
      : 'You are in READ-ONLY PLAN MODE. You CAN call the read tools below to inspect real remote repos and files before writing your plan, but do NOT edit files or create repos.',
    '',
    'HOW TO CALL TOOLS:',
    'Emit one or more XML tags using valid JSON, then STOP and wait for <gaeo_tool_result>:',
    '<gaeo_tool>{"tool":"tool_name","args":{...}}</gaeo_tool>',
    '',
    'RULES:',
    '1. If the user mentions a project/repo name not yet in workspace (e.g. "add slopmaxxx"), call list_my_repos or add_project_repo immediately — do NOT ask for confirmation first.',
    '2. When editing an existing remote file, call read_file first so you inspect exact contents before calling patch_file or write_file.',
    '3. For multi-file or risky code edits on an established repo, prefer creating a branch with create_branch, committing to that branch, and opening a PR with create_pull_request (unless the user explicitly says to commit directly to main).',
    '4. Never claim an action succeeded unless you received "ok": true in <gaeo_tool_result>. Report any real GitHub API error honestly (e.g., if a token lacks repo/workflow permission).',
    '5. When all actions are complete, give a concise, plain-English final answer with no <gaeo_tool> tags.',
    '',
    'AVAILABLE READ TOOLS:',
    readToolsDoc,
    ...(allowWrite ? ['', 'AVAILABLE WRITE & AUTONOMOUS TOOLS:', writeToolsDoc] : [])
  ].join('\n');
}

export function describeToolActivity(call) {
  const t = call?.tool || '';
  const a = call?.args || {};
  const target = a.repo || a.name || '';
  switch (t) {
    case 'web_search': return `Searching the web for "${String(a.query || '').slice(0, 60)}"...`;
    case 'scrape_url': return `Scraping ${String(a.url || 'web page').slice(0, 60)}...`;
    case 'list_my_repos': return a.query ? `Searching your GitHub repos for "${a.query}"...` : 'Listing your GitHub repositories...';
    case 'add_project_repo': return `Adding ${target || 'repository'} to GAEO projects...`;
    case 'remove_project_repo': return `Removing ${target || 'project'} from sidebar...`;
    case 'switch_project': return `Switching workspace to ${target || 'project'}...`;
    case 'create_repo': return `Creating remote repository ${target}...`;
    case 'get_repo_info': return `Inspecting ${target}...`;
    case 'list_branches': return `Listing branches on ${target}...`;
    case 'get_repo_tree': return `Browsing ${target}${a.path ? '/' + a.path : ''}...`;
    case 'read_file': return `Reading ${target}/${a.path || ''}...`;
    case 'search_code': return `Searching "${a.query || ''}" in ${target}...`;
    case 'create_branch': return `Creating branch ${a.branch || ''} on ${target}...`;
    case 'write_file': return `Writing ${target}/${a.path || ''}...`;
    case 'patch_file': return `Editing ${target}/${a.path || ''}...`;
    case 'delete_file': return `Deleting ${target}/${a.path || ''}...`;
    case 'list_pull_requests': return `Checking Pull Requests on ${target}...`;
    case 'create_pull_request': return `Opening Pull Request on ${target}...`;
    case 'merge_pull_request': return `Merging PR #${a.pull_number || ''} on ${target}...`;
    case 'list_issues': return `Checking issues on ${target}...`;
    case 'create_issue': return `Creating issue on ${target}...`;
    case 'comment_issue': return `Commenting on #${a.issue_number || ''} in ${target}...`;
    case 'dispatch_cloud_agent': return `Dispatching cloud agent on ${target}...`;
    default: return `Running ${t}...`;
  }
}

export function isReadOnlyTool(toolName) {
  return READ_ONLY_TOOLS.has(toolName);
}

export async function executeGaeoTool(call, ctx) {
  const { tool, args = {} } = call || {};
  const {
    ghFetch,
    state,
    allowWrite = true,
    webSearch,
    scrapeUrl,
    addRepoToWorkspace,
    removeRepoFromWorkspace,
    switchWorkspaceContact,
    createNewProjectRepo,
    installWorkflowOnRepo,
    dispatchCloudAgentTask
  } = ctx;

  if (!allowWrite && !isReadOnlyTool(tool)) {
    return {
      ok: false,
      tool,
      summary: `Blocked ${tool} in read-only Plan mode`,
      error: 'Write tools are disabled in Plan mode. Switch to Ask or Agent mode to execute changes.'
    };
  }

  // Live Web Search & Web Scraping tools (do not require a GitHub token)
  if (tool === 'web_search') {
    const query = String(args.query || args.q || '').trim();
    if (!query) return { ok: false, tool, summary: 'web_search failed: missing query', error: 'Provide a non-empty search query.' };
    if (!webSearch) return { ok: false, tool, summary: 'web_search unavailable', error: 'Live web search is disabled or offline.' };
    try {
      const res = await webSearch(query, Math.max(1, Math.min(10, Number(args.limit) || 6)));
      const count = Array.isArray(res?.results) ? res.results.length : 0;
      return {
        ok: true,
        tool,
        summary: `Searched web for "${query}" (${count} result${count === 1 ? '' : 's'})`,
        data: res
      };
    } catch (err) {
      return { ok: false, tool, summary: `web_search failed: ${err.message}`, error: err.message };
    }
  }

  if (tool === 'scrape_url') {
    const targetUrl = String(args.url || '').trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      return { ok: false, tool, summary: 'scrape_url failed: invalid URL', error: 'Provide a valid public http(s) URL.' };
    }
    if (!scrapeUrl) return { ok: false, tool, summary: 'scrape_url unavailable', error: 'Live web scraping is disabled or offline.' };
    try {
      const res = await scrapeUrl(targetUrl, Math.max(800, Math.min(14000, Number(args.max_chars) || 8000)));
      return {
        ok: true,
        tool,
        url: res?.url || targetUrl,
        summary: `Scraped ${res?.title || targetUrl}`,
        data: res
      };
    } catch (err) {
      return { ok: false, tool, summary: `scrape_url failed: ${err.message}`, error: err.message };
    }
  }

  if (!state.token) {
    return {
      ok: false,
      tool,
      summary: `Missing GitHub token for ${tool}`,
      error: 'No GitHub token is configured in Settings. Open Settings -> Connection and save your GitHub Personal Access Token.'
    };
  }

  let cachedUserRepos = null;
  async function loadUserRepos() {
    if (cachedUserRepos) return cachedUserRepos;
    const list = await ghFetch('/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member');
    cachedUserRepos = Array.isArray(list) ? list : [];
    return cachedUserRepos;
  }

  async function resolveRepoFullName(raw) {
    const cleaned = normalizeRepoSlug(raw);
    if (!cleaned) {
      if (state.activeRepo) return state.activeRepo;
      throw new Error('Specify a repository name (e.g. "Ricksmer/Slopmaxxx" or "Slopmaxxx").');
    }
    if (cleaned.includes('/')) {
      // Check case-exact match in user repos if available, otherwise use cleaned directly
      try {
        const meta = await ghFetch(`/repos/${cleaned}`);
        if (meta?.full_name) return meta.full_name;
      } catch {
        // Fallback: search accessible repos case-insensitively
        const all = await loadUserRepos();
        const found = all.find((r) => r.full_name.toLowerCase() === cleaned.toLowerCase());
        if (found) return found.full_name;
        throw new Error(`Repository "${cleaned}" was not found or your GitHub token does not have access to it.`);
      }
      return cleaned;
    }

    // Short repo name (e.g. "slopmaxxx") -> match workspace first, then live GitHub repos
    const lower = cleaned.toLowerCase();
    const inWorkspace = state.repos.find((r) => (r.split('/')[1] || '').toLowerCase() === lower);
    if (inWorkspace) return inWorkspace;

    const all = await loadUserRepos();
    const exact = all.find((r) => (r.name || '').toLowerCase() === lower);
    if (exact) return exact.full_name;
    const partial = all.find((r) => (r.name || '').toLowerCase().includes(lower) || (r.full_name || '').toLowerCase().includes(lower));
    if (partial) return partial.full_name;

    throw new Error(`Could not find a GitHub repository matching "${cleaned}" on your account. Check your token permissions or exact repo name.`);
  }

  async function getDefaultBranch(repo) {
    const meta = await ghFetch(`/repos/${repo}`);
    return meta?.default_branch || 'main';
  }

  try {
    switch (tool) {
      case 'list_my_repos': {
        const all = await loadUserRepos();
        const q = String(args.query || '').trim().toLowerCase();
        const limit = Math.max(1, Math.min(50, Number(args.limit) || 30));
        const filtered = q
          ? all.filter((r) =>
              (r.full_name || '').toLowerCase().includes(q) ||
              (r.description || '').toLowerCase().includes(q)
            )
          : all;
        const workspaceLower = new Set(state.repos.map((r) => r.toLowerCase()));
        const items = filtered.slice(0, limit).map((r) => ({
          full_name: r.full_name,
          name: r.name,
          private: Boolean(r.private),
          default_branch: r.default_branch || 'main',
          description: r.description || '',
          html_url: r.html_url,
          updated_at: r.updated_at,
          in_workspace: workspaceLower.has((r.full_name || '').toLowerCase())
        }));
        return {
          ok: true,
          tool,
          summary: `Found ${filtered.length} GitHub repo(s)${q ? ` matching "${args.query}"` : ''}`,
          data: { total: filtered.length, repos: items }
        };
      }

      case 'add_project_repo': {
        const fullName = await resolveRepoFullName(args.repo || args.name);
        const meta = await ghFetch(`/repos/${fullName}`);
        const exactFullName = meta.full_name || fullName;
        const isPrivate = meta.private === true;
        const alreadyAdded = state.repos.some((r) => r.toLowerCase() === exactFullName.toLowerCase());

        let workflowStatus = 'skipped';
        let workflowWarning = '';
        if (args.install_workflow !== false && installWorkflowOnRepo) {
          const wfRes = await installWorkflowOnRepo(exactFullName, meta.owner?.login || exactFullName.split('/')[0]);
          workflowStatus = wfRes.status;
          workflowWarning = wfRes.warning || '';
        }

        await addRepoToWorkspace(exactFullName, {
          isPrivate,
          previewUrl: String(args.preview_url || '').trim(),
          switchTo: Boolean(args.switch_to)
        });

        return {
          ok: true,
          tool,
          url: meta.html_url,
          summary: alreadyAdded
            ? `${exactFullName} is already in GAEO projects (${workflowStatus})`
            : `Added ${exactFullName} to GAEO projects`,
          data: {
            full_name: exactFullName,
            html_url: meta.html_url,
            private: isPrivate,
            default_branch: meta.default_branch || 'main',
            already_in_workspace: alreadyAdded,
            workflow_status: workflowStatus,
            workflow_warning: workflowWarning
          }
        };
      }

      case 'remove_project_repo': {
        const raw = normalizeRepoSlug(args.repo || args.name);
        const match = state.repos.find(
          (r) => r.toLowerCase() === raw.toLowerCase() || (r.split('/')[1] || '').toLowerCase() === raw.toLowerCase()
        );
        if (!match) {
          return {
            ok: false,
            tool,
            summary: `Project "${raw}" not in workspace`,
            error: `Project "${raw}" is not currently in GAEO's workspace list (${state.repos.join(', ')}).`
          };
        }
        await removeRepoFromWorkspace(match);
        return {
          ok: true,
          tool,
          summary: `Removed ${match} from GAEO sidebar`,
          data: { removed: match, remaining_repos: [...state.repos] }
        };
      }

      case 'switch_project': {
        const raw = String(args.repo || '').trim();
        if (/^gaeo$/i.test(raw)) {
          switchWorkspaceContact('gaeo');
          return { ok: true, tool, summary: 'Switched workspace to GAEO (All Floors)', data: { activeContact: 'gaeo' } };
        }
        const fullName = await resolveRepoFullName(raw);
        if (!state.repos.some((r) => r.toLowerCase() === fullName.toLowerCase())) {
          await addRepoToWorkspace(fullName, { switchTo: true });
        } else {
          const exact = state.repos.find((r) => r.toLowerCase() === fullName.toLowerCase()) || fullName;
          switchWorkspaceContact(`manager:${exact}`);
        }
        return { ok: true, tool, summary: `Switched workspace to ${fullName}`, data: { activeRepo: fullName } };
      }

      case 'create_repo': {
        const name = String(args.name || '').trim();
        if (!name) throw new Error('Repository name is required.');
        const res = await createNewProjectRepo({
          name,
          description: String(args.description || '').trim(),
          isPrivate: args.private !== false,
          installWorkflow: args.install_workflow !== false,
          initialTask: String(args.initial_task || '').trim()
        });
        return {
          ok: true,
          tool,
          url: res.htmlUrl,
          summary: `Created remote repo ${res.fullName}`,
          data: res
        };
      }

      case 'get_repo_info': {
        const fullName = await resolveRepoFullName(args.repo);
        const [meta, branches] = await Promise.all([
          ghFetch(`/repos/${fullName}`),
          ghFetch(`/repos/${fullName}/branches?per_page=20`).catch(() => [])
        ]);
        return {
          ok: true,
          tool,
          url: meta.html_url,
          summary: `Inspected ${fullName}`,
          data: {
            full_name: meta.full_name,
            description: meta.description || '',
            private: Boolean(meta.private),
            default_branch: meta.default_branch || 'main',
            language: meta.language || '',
            open_issues_count: meta.open_issues_count || 0,
            html_url: meta.html_url,
            branches: Array.isArray(branches) ? branches.map((b) => b.name) : []
          }
        };
      }

      case 'list_branches': {
        const fullName = await resolveRepoFullName(args.repo);
        const branches = await ghFetch(`/repos/${fullName}/branches?per_page=50`);
        return {
          ok: true,
          tool,
          summary: `Listed ${Array.isArray(branches) ? branches.length : 0} branch(es) on ${fullName}`,
          data: {
            repo: fullName,
            branches: (Array.isArray(branches) ? branches : []).map((b) => ({
              name: b.name,
              sha: b.commit?.sha?.slice(0, 10) || '',
              protected: Boolean(b.protected)
            }))
          }
        };
      }

      case 'get_repo_tree': {
        const fullName = await resolveRepoFullName(args.repo);
        const subPath = String(args.path || '').replace(/^\/+|\/+$/g, '');
        const branch = String(args.branch || '').trim();

        if (args.recursive && !subPath) {
          const ref = branch || (await getDefaultBranch(fullName));
          const treeRes = await ghFetch(`/repos/${fullName}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
          const entries = (treeRes?.tree || []).slice(0, 250).map((item) => ({
            path: item.path,
            type: item.type === 'tree' ? 'dir' : 'file',
            size: item.size || 0
          }));
          return {
            ok: true,
            tool,
            summary: `Listed ${entries.length} path(s) in ${fullName}`,
            data: { repo: fullName, branch: ref, truncated: Boolean(treeRes?.truncated) || (treeRes?.tree?.length || 0) > 250, entries }
          };
        }

        const encodedPath = encodeRepoPath(subPath);
        const qs = branch ? `?ref=${encodeURIComponent(branch)}` : '';
        const res = await ghFetch(`/repos/${fullName}/contents${encodedPath ? '/' + encodedPath : ''}${qs}`);
        const list = Array.isArray(res) ? res : [res];
        const entries = list.slice(0, 200).map((f) => ({
          name: f.name,
          path: f.path,
          type: f.type,
          size: f.size || 0
        }));
        return {
          ok: true,
          tool,
          summary: `Listed ${entries.length} item(s) in ${fullName}/${subPath || ''}`,
          data: { repo: fullName, path: subPath || '/', entries }
        };
      }

      case 'read_file': {
        const fullName = await resolveRepoFullName(args.repo);
        const filePath = String(args.path || '').replace(/^\/+/, '');
        if (!filePath) throw new Error('Specify a file path to read.');
        if (SENSITIVE_PATH_RE.test(filePath)) {
          throw new Error(`Refusing to read sensitive secret file "${filePath}".`);
        }
        const branch = String(args.branch || '').trim();
        const qs = branch ? `?ref=${encodeURIComponent(branch)}` : '';
        const res = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}${qs}`);
        if (Array.isArray(res)) {
          return {
            ok: false,
            tool,
            summary: `${filePath} is a directory`,
            error: `"${filePath}" is a directory. Use get_repo_tree to list it.`
          };
        }
        if (!res?.content) {
          throw new Error(`File "${filePath}" is empty or too large for GitHub Contents API (>1MB).`);
        }
        const fullText = base64ToUtf8(res.content);
        const lines = fullText.split('\n');
        const startLine = Math.max(1, Number(args.start_line) || 1);
        const endLine = Math.min(lines.length, Number(args.end_line) || lines.length);
        let slice = lines.slice(startLine - 1, endLine).join('\n');
        let truncated = false;
        if (slice.length > 16000) {
          slice = slice.slice(0, 16000) + '\n... [truncated — pass start_line/end_line to read more]';
          truncated = true;
        }
        return {
          ok: true,
          tool,
          url: res.html_url,
          summary: `Read ${fullName}/${filePath} (${lines.length} lines)`,
          data: {
            repo: fullName,
            path: res.path,
            sha: res.sha,
            total_lines: lines.length,
            start_line: startLine,
            end_line: endLine,
            truncated,
            content: slice
          }
        };
      }

      case 'search_code': {
        const fullName = await resolveRepoFullName(args.repo);
        const q = String(args.query || '').trim();
        if (!q) throw new Error('Specify a search query.');
        const res = await ghFetch(`/search/code?q=${encodeURIComponent(`${q} repo:${fullName}`)}&per_page=15`);
        const matches = (res?.items || []).map((item) => ({
          path: item.path,
          name: item.name,
          html_url: item.html_url
        }));
        return {
          ok: true,
          tool,
          summary: `Found ${matches.length} file(s) matching "${q}" in ${fullName}`,
          data: { repo: fullName, total_count: res?.total_count || matches.length, matches }
        };
      }

      case 'create_branch': {
        const fullName = await resolveRepoFullName(args.repo);
        const branchName = String(args.branch || '').trim().replace(/^refs\/heads\//, '');
        if (!branchName) throw new Error('Specify a new branch name.');
        const baseBranch = String(args.from_branch || '').trim() || (await getDefaultBranch(fullName));
        const refData = await ghFetch(`/repos/${fullName}/git/ref/heads/${encodeRepoPath(baseBranch)}`);
        const sha = refData?.object?.sha;
        if (!sha) throw new Error(`Could not resolve base branch "${baseBranch}".`);
        await ghFetch(`/repos/${fullName}/git/refs`, {
          method: 'POST',
          body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha })
        });
        return {
          ok: true,
          tool,
          url: `https://github.com/${fullName}/tree/${encodeRepoPath(branchName)}`,
          summary: `Created branch ${branchName} from ${baseBranch} on ${fullName}`,
          data: { repo: fullName, branch: branchName, from_branch: baseBranch, sha }
        };
      }

      case 'write_file': {
        const fullName = await resolveRepoFullName(args.repo);
        const filePath = String(args.path || '').replace(/^\/+/, '');
        if (!filePath) throw new Error('Specify a target file path.');
        if (SENSITIVE_PATH_RE.test(filePath)) {
          throw new Error(`Refusing to write sensitive secret file "${filePath}".`);
        }
        const content = String(args.content ?? '');
        const branch = String(args.branch || '').trim() || (await getDefaultBranch(fullName));
        const message = String(args.message || '').trim() || `chore(gaeo): update ${filePath}`;

        let existingSha = null;
        try {
          const existing = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}?ref=${encodeURIComponent(branch)}`);
          if (existing && !Array.isArray(existing) && existing.sha) existingSha = existing.sha;
        } catch {
          /* creating new file */
        }

        const payload = {
          message,
          content: utf8ToBase64(content),
          branch
        };
        if (existingSha) payload.sha = existingSha;

        const saved = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        return {
          ok: true,
          tool,
          url: saved?.commit?.html_url || saved?.content?.html_url,
          summary: `${existingSha ? 'Updated' : 'Created'} ${fullName}/${filePath} on ${branch}`,
          data: {
            repo: fullName,
            path: filePath,
            branch,
            action: existingSha ? 'updated' : 'created',
            commit_sha: saved?.commit?.sha?.slice(0, 10) || '',
            commit_url: saved?.commit?.html_url || '',
            file_url: saved?.content?.html_url || ''
          }
        };
      }

      case 'patch_file': {
        const fullName = await resolveRepoFullName(args.repo);
        const filePath = String(args.path || '').replace(/^\/+/, '');
        if (!filePath) throw new Error('Specify a file path to patch.');
        if (SENSITIVE_PATH_RE.test(filePath)) {
          throw new Error(`Refusing to modify sensitive secret file "${filePath}".`);
        }
        const findStr = String(args.find ?? '');
        const replaceStr = String(args.replace ?? '');
        if (!findStr) throw new Error('Specify the exact "find" string to replace.');
        const branch = String(args.branch || '').trim() || (await getDefaultBranch(fullName));
        const message = String(args.message || '').trim() || `fix(gaeo): edit ${filePath}`;

        const existing = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}?ref=${encodeURIComponent(branch)}`);
        if (!existing?.content || !existing?.sha) {
          throw new Error(`File "${filePath}" not found on branch "${branch}".`);
        }
        const original = base64ToUtf8(existing.content);
        if (!original.includes(findStr)) {
          throw new Error(`Target snippet not found in "${filePath}". Call read_file first and pass the exact existing text.`);
        }
        const updated = original.replace(findStr, replaceStr);
        const saved = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}`, {
          method: 'PUT',
          body: JSON.stringify({
            message,
            content: utf8ToBase64(updated),
            sha: existing.sha,
            branch
          })
        });
        return {
          ok: true,
          tool,
          url: saved?.commit?.html_url || saved?.content?.html_url,
          summary: `Edited ${fullName}/${filePath} on ${branch}`,
          data: {
            repo: fullName,
            path: filePath,
            branch,
            commit_sha: saved?.commit?.sha?.slice(0, 10) || '',
            commit_url: saved?.commit?.html_url || ''
          }
        };
      }

      case 'delete_file': {
        const fullName = await resolveRepoFullName(args.repo);
        const filePath = String(args.path || '').replace(/^\/+/, '');
        if (!filePath) throw new Error('Specify a file path to delete.');
        const branch = String(args.branch || '').trim() || (await getDefaultBranch(fullName));
        const message = String(args.message || '').trim() || `chore(gaeo): delete ${filePath}`;

        const existing = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}?ref=${encodeURIComponent(branch)}`);
        if (!existing?.sha) throw new Error(`File "${filePath}" not found on "${branch}".`);

        const deleted = await ghFetch(`/repos/${fullName}/contents/${encodeRepoPath(filePath)}`, {
          method: 'DELETE',
          body: JSON.stringify({ message, sha: existing.sha, branch })
        });
        return {
          ok: true,
          tool,
          url: deleted?.commit?.html_url,
          summary: `Deleted ${fullName}/${filePath} on ${branch}`,
          data: { repo: fullName, path: filePath, branch, commit_sha: deleted?.commit?.sha?.slice(0, 10) || '' }
        };
      }

      case 'list_pull_requests': {
        const fullName = await resolveRepoFullName(args.repo);
        const prState = ['open', 'closed', 'all'].includes(args.state) ? args.state : 'open';
        const prs = await ghFetch(`/repos/${fullName}/pulls?state=${prState}&per_page=20`);
        const items = (Array.isArray(prs) ? prs : []).map((p) => ({
          number: p.number,
          title: p.title,
          state: p.state,
          head: p.head?.ref,
          base: p.base?.ref,
          html_url: p.html_url
        }));
        return {
          ok: true,
          tool,
          summary: `Found ${items.length} ${prState} PR(s) on ${fullName}`,
          data: { repo: fullName, pull_requests: items }
        };
      }

      case 'create_pull_request': {
        const fullName = await resolveRepoFullName(args.repo);
        const head = String(args.head || '').trim();
        const title = String(args.title || '').trim();
        if (!head || !title) throw new Error('Specify both "head" branch and "title" to create a Pull Request.');
        const base = String(args.base || '').trim() || (await getDefaultBranch(fullName));
        const pr = await ghFetch(`/repos/${fullName}/pulls`, {
          method: 'POST',
          body: JSON.stringify({
            title,
            head,
            base,
            body: String(args.body || 'Created autonomously by GAEO.')
          })
        });
        return {
          ok: true,
          tool,
          url: pr.html_url,
          summary: `Opened PR #${pr.number} on ${fullName}`,
          data: { repo: fullName, number: pr.number, title: pr.title, html_url: pr.html_url, head, base }
        };
      }

      case 'merge_pull_request': {
        const fullName = await resolveRepoFullName(args.repo);
        const num = Number(args.pull_number || args.number);
        if (!num) throw new Error('Specify pull_number to merge.');
        const method = ['merge', 'squash', 'rebase'].includes(args.merge_method) ? args.merge_method : 'squash';
        const merged = await ghFetch(`/repos/${fullName}/pulls/${num}/merge`, {
          method: 'PUT',
          body: JSON.stringify({ merge_method: method })
        });
        return {
          ok: true,
          tool,
          url: `https://github.com/${fullName}/pull/${num}`,
          summary: `Merged PR #${num} on ${fullName}`,
          data: { repo: fullName, number: num, merged: Boolean(merged?.merged), sha: merged?.sha || '' }
        };
      }

      case 'list_issues': {
        const fullName = await resolveRepoFullName(args.repo);
        const issueState = ['open', 'closed', 'all'].includes(args.state) ? args.state : 'open';
        const issues = await ghFetch(`/repos/${fullName}/issues?state=${issueState}&per_page=20`);
        const items = (Array.isArray(issues) ? issues : [])
          .filter((i) => !i.pull_request)
          .map((i) => ({ number: i.number, title: i.title, state: i.state, html_url: i.html_url }));
        return {
          ok: true,
          tool,
          summary: `Found ${items.length} ${issueState} issue(s) on ${fullName}`,
          data: { repo: fullName, issues: items }
        };
      }

      case 'create_issue': {
        const fullName = await resolveRepoFullName(args.repo);
        const title = String(args.title || '').trim();
        if (!title) throw new Error('Specify an issue title.');
        const issue = await ghFetch(`/repos/${fullName}/issues`, {
          method: 'POST',
          body: JSON.stringify({
            title,
            body: String(args.body || ''),
            ...(Array.isArray(args.labels) && args.labels.length ? { labels: args.labels } : {})
          })
        });
        return {
          ok: true,
          tool,
          url: issue.html_url,
          summary: `Created issue #${issue.number} on ${fullName}`,
          data: { repo: fullName, number: issue.number, html_url: issue.html_url }
        };
      }

      case 'comment_issue': {
        const fullName = await resolveRepoFullName(args.repo);
        const num = Number(args.issue_number || args.number);
        const body = String(args.body || '').trim();
        if (!num || !body) throw new Error('Specify both issue_number and body.');
        const c = await ghFetch(`/repos/${fullName}/issues/${num}/comments`, {
          method: 'POST',
          body: JSON.stringify({ body })
        });
        return {
          ok: true,
          tool,
          url: c.html_url,
          summary: `Commented on #${num} in ${fullName}`,
          data: { repo: fullName, issue_number: num, comment_id: c.id, html_url: c.html_url }
        };
      }

      case 'dispatch_cloud_agent': {
        const fullName = await resolveRepoFullName(args.repo);
        const task = String(args.task || '').trim();
        if (!task) throw new Error('Specify a task for the cloud agent.');
        if (!dispatchCloudAgentTask) throw new Error('Cloud agent dispatcher unavailable.');
        const res = await dispatchCloudAgentTask(fullName, task, args.model);
        return {
          ok: true,
          tool,
          url: res.html_url,
          summary: `Dispatched OpenCode cloud runner on ${fullName} (#${res.number})`,
          data: res
        };
      }

      default:
        return {
          ok: false,
          tool,
          summary: `Unknown tool "${tool}"`,
          error: `Tool "${tool}" does not exist. Use only tools listed in AVAILABLE TOOLS.`
        };
    }
  } catch (err) {
    return {
      ok: false,
      tool,
      summary: `${tool} failed: ${err.message}`,
      error: err.message
    };
  }
}

export function tryDetectDirectWorkspaceIntent(promptText) {
  const s = String(promptText || '').trim();
  if (!s) return null;

  // Match natural requests like:
  // "Hey gaeo can u add my repository project slopmaxxx as one of our projects"
  // "add repo Ricksmer/Slopmaxxx to our projects"
  // "connect my repo slopmaxxx"
  const addMatch = s.match(
    /\b(?:add|connect|import|include|link|register)\s+(?:my\s+|the\s+|existing\s+)?(?:github\s+)?(?:repo(?:sitory)?(?:\s+project)?|project(?:\s+repo(?:sitory)?)?)\s+[`"']?([a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?)[`"']?/i
  ) || s.match(
    /\b(?:add|connect|import|include|link)\s+[`"']?([a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+)[`"']?\s+(?:as|to)\s+(?:one\s+of\s+)?(?:our|my|the)\s+projects?/i
  );
  if (addMatch && !/\b(?:create|make|new|start|build)\s+(?:a\s+)?(?:brand[- ]?new|new)\s+repo/i.test(s)) {
    const candidate = addMatch[1];
    if (candidate && !/^(a|an|the|my|our|new|this|that|project|repo|repository)$/i.test(candidate)) {
      return { tool: 'add_project_repo', args: { repo: candidate, install_workflow: true, switch_to: false } };
    }
  }

  return null;
}
