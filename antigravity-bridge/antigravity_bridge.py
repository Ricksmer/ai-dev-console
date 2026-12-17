"""
GAEO <-> Real Google Antigravity Bridge (v2.0)

Runs the real signed-in Antigravity CLI (`agy`) so GAEO uses your ACTUAL Antigravity models
(Gemini 4 Neon / Carbon / Hydrogen, Orchestrator, Claude Opus 5.5, Claude Sonnet 5.5),
real Thinking Effort levels (`low`, `medium`, `high`, `xhigh`), real agent capabilities
(`--mode plan` / `--mode auto`), and live account quota (`agy usage --json`).

Falls back gracefully to Vertex AI REST (with `thinkingConfig.thinkingLevel`) or the
`google-antigravity` Python SDK only when `agy` CLI is not installed on the host.

Protected by a private Bearer token (`GAEO_BRIDGE_TOKEN`) and CORS.
"""

import asyncio
import json
import os
import re
import secrets
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from google.antigravity import Agent, LocalAgentConfig
    HAS_AGY_SDK = True
except ImportError:
    Agent = None  # type: ignore
    LocalAgentConfig = None  # type: ignore
    HAS_AGY_SDK = False

BRIDGE_TOKEN = os.environ.get("GAEO_BRIDGE_TOKEN", "").strip()
BRIDGE_PASSWORD = os.environ.get("GAEO_BRIDGE_PASSWORD", "").strip()
DEFAULT_AGY_MODEL = os.environ.get("ANTIGRAVITY_MODEL", "gemini-4-neon").strip() or "gemini-4-neon"
DEFAULT_AGY_EFFORT = os.environ.get("ANTIGRAVITY_EFFORT", "medium").strip().lower() or "medium"
AGY_AUTO_APPROVE = os.environ.get("AGY_AUTO_APPROVE", "0").strip() == "1"
AGY_DEFAULT_CWD = os.environ.get("AGY_DEFAULT_CWD", "").strip()
AGY_TIMEOUT_SECONDS = max(30, int(os.environ.get("AGY_TIMEOUT_SECONDS", "300")))

VALID_EFFORTS = ("low", "medium", "high", "xhigh")

# Canonical model metadata matching `agy models`
KNOWN_MODEL_SPECS: Dict[str, Dict[str, Any]] = {
    "gemini-4-neon": {
        "name": "Gemini 4 Neon",
        "group": "Gemini Models",
        "efforts": ["low", "medium", "high", "xhigh"],
        "default_effort": "high",
    },
    "gemini-4-carbon": {
        "name": "Gemini 4 Carbon",
        "group": "Gemini Models",
        "efforts": ["low", "medium", "high"],
        "default_effort": "medium",
    },
    "gemini-4-hydrogen": {
        "name": "Gemini 4 Hydrogen",
        "group": "Gemini Models",
        "efforts": ["low", "medium", "high", "xhigh"],
        "default_effort": "high",
    },
    "gemini-pro-orchestrator-neon": {
        "name": "Orchestrator (Neon)",
        "group": "Gemini Models",
        "efforts": [],
        "default_effort": "",
    },
    "gemini-pro-orchestrator": {
        "name": "Orchestrator (Carbon)",
        "group": "Gemini Models",
        "efforts": [],
        "default_effort": "",
    },
    "gemini-pro-orchestrator-argon": {
        "name": "Orchestrator (Argon)",
        "group": "Gemini Models",
        "efforts": [],
        "default_effort": "",
    },
    "claude-opus-5-5": {
        "name": "Claude Opus 5.5",
        "group": "Claude and GPT models",
        "efforts": ["low", "medium", "high"],
        "default_effort": "medium",
    },
    "claude-sonnet-5-5": {
        "name": "Claude Sonnet 5.5",
        "group": "Claude and GPT models",
        "efforts": ["low", "medium", "high"],
        "default_effort": "medium",
    },
}

_CACHE: Dict[str, Any] = {
    "models": None,
    "models_at": 0.0,
    "usage": None,
    "usage_at": 0.0,
    "agy_version": None,
}

app = FastAPI(title="GAEO Antigravity Bridge", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    system: Optional[str] = ""
    messages: List[ChatMessage]
    mode: Optional[str] = "ask"
    model: Optional[str] = None
    effort: Optional[str] = None
    conversation_id: Optional[str] = None
    workspace_dir: Optional[str] = None
    native_agent: Optional[bool] = False


def verify_auth(authorization: Optional[str]):
    if not BRIDGE_TOKEN and not BRIDGE_PASSWORD:
        raise HTTPException(
            status_code=500,
            detail="Set GAEO_BRIDGE_PASSWORD (or GAEO_BRIDGE_TOKEN) on the bridge server.",
        )
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer password or token.")
    provided = authorization.removeprefix("Bearer ").strip()
    ok_tok = bool(BRIDGE_TOKEN) and secrets.compare_digest(provided, BRIDGE_TOKEN)
    ok_pwd = bool(BRIDGE_PASSWORD) and secrets.compare_digest(provided, BRIDGE_PASSWORD)
    if not (ok_tok or ok_pwd):
        raise HTTPException(status_code=403, detail="Invalid bridge password or token.")


def find_agy_binary() -> Optional[str]:
    env_bin = os.environ.get("AGY_BIN", "").strip()
    if env_bin and Path(env_bin).is_file():
        return env_bin
    for name in ("agy", "agy.exe"):
        found = shutil.which(name)
        if found:
            return found
    home = Path.home()
    candidates = [
        home / ".gemini" / "bin" / "agy.exe",
        home / ".gemini" / "bin" / "agy",
        home / ".local" / "bin" / "agy",
        Path("/usr/local/bin/agy"),
    ]
    for p in candidates:
        if p.is_file():
            return str(p)
    return None


def get_agy_version(agy_bin: Optional[str]) -> str:
    if not agy_bin:
        return ""
    if _CACHE["agy_version"] is not None:
        return _CACHE["agy_version"]
    try:
        out = subprocess.check_output(
            [agy_bin, "--version"],
            stderr=subprocess.STDOUT,
            timeout=8,
        )
        ver = out.decode("utf-8", "ignore").strip().splitlines()[-1].strip()
        _CACHE["agy_version"] = ver
        return ver
    except Exception:
        _CACHE["agy_version"] = ""
        return ""


def normalize_effort(raw: Optional[str], supported: List[str], default_effort: str = "medium") -> str:
    if not supported:
        return ""
    val = (raw or "").strip().lower()
    if val in ("extra", "extra-high", "extra_high", "extra high", "max"):
        val = "xhigh"
    if val in supported:
        return val
    if val == "xhigh" and "high" in supported:
        return "high"
    if default_effort in supported:
        return default_effort
    return supported[0]


def parse_agy_models_output(raw_text: str) -> Dict[str, Any]:
    raw_ids: List[str] = []
    grouped: Dict[str, Dict[str, Any]] = {}

    for line in raw_text.splitlines():
        line = line.strip()
        if not line or line.lower().startswith("fetching"):
            continue
        parts = re.split(r"\t+|\s{2,}", line, maxsplit=1)
        model_id = parts[0].strip()
        label = parts[1].strip() if len(parts) > 1 else model_id
        if not re.match(r"^[a-z0-9][a-z0-9._-]+$", model_id, re.I):
            continue
        raw_ids.append(model_id)

        m = re.match(r"^(.+?)-(low|medium|high|xhigh)$", model_id, re.I)
        if m:
            base_id = m.group(1).lower()
            effort = m.group(2).lower()
        else:
            base_id = model_id.lower()
            effort = ""

        spec = KNOWN_MODEL_SPECS.get(base_id, {})
        clean_name = spec.get("name") or re.sub(r"\s*\((Low|Medium|High|XHigh)\)\s*$", "", label, flags=re.I).strip()
        group_name = spec.get("group") or ("Claude and GPT models" if "claude" in base_id or "gpt" in base_id else "Gemini Models")

        if base_id not in grouped:
            grouped[base_id] = {
                "id": base_id,
                "name": clean_name,
                "group": group_name,
                "efforts": [],
                "default_effort": spec.get("default_effort", "medium" if effort else ""),
                "variant_ids": {},
            }
        if effort and effort not in grouped[base_id]["efforts"]:
            grouped[base_id]["efforts"].append(effort)
        if effort:
            grouped[base_id]["variant_ids"][effort] = model_id
        else:
            grouped[base_id]["variant_ids"]["default"] = model_id

    effort_order = {"low": 0, "medium": 1, "high": 2, "xhigh": 3}
    models_list = []
    for item in grouped.values():
        item["efforts"].sort(key=lambda e: effort_order.get(e, 99))
        if item["efforts"] and item["default_effort"] not in item["efforts"]:
            item["default_effort"] = "medium" if "medium" in item["efforts"] else item["efforts"][0]
        models_list.append(item)

    return {"models": models_list, "raw_ids": raw_ids}


def resolve_agy_model_and_effort(
    requested_model: Optional[str],
    requested_effort: Optional[str],
    available_raw_ids: Optional[List[str]] = None,
) -> Tuple[str, str, str]:
    """
    Returns (cli_model_arg, base_model_id, resolved_effort).
    Maps e.g. ('antigravity/gemini-4-neon', 'xhigh') -> ('gemini-4-neon-xhigh', 'gemini-4-neon', 'xhigh').
    """
    raw = (requested_model or "").strip()
    if raw in ("", "antigravity-pro", "antigravity/pro"):
        raw = DEFAULT_AGY_MODEL

    # Strip prefixes like antigravity/, google/, anthropic/, gemini/
    raw = re.sub(r"^(antigravity|google|anthropic|gemini)/", "", raw, flags=re.I).strip().lower()

    # Handle inline effort suffix if caller passed gemini-4-neon-high
    embedded_effort = ""
    m = re.match(r"^(.+?)-(low|medium|high|xhigh)$", raw)
    if m:
        base_id = m.group(1)
        embedded_effort = m.group(2)
    else:
        base_id = raw

    if base_id == "gemini-4-argon":
        # Map legacy Argon alias to Carbon when running via Antigravity CLI if Argon isn't listed
        if available_raw_ids and not any(x.startswith("gemini-4-argon") for x in available_raw_ids):
            base_id = "gemini-4-carbon"

    spec = KNOWN_MODEL_SPECS.get(base_id)
    supported_efforts = spec["efforts"] if spec else list(VALID_EFFORTS)
    default_effort = spec["default_effort"] if spec else DEFAULT_AGY_EFFORT
    resolved_effort = normalize_effort(requested_effort or embedded_effort or default_effort, supported_efforts, default_effort)

    if resolved_effort:
        suffixed = f"{base_id}-{resolved_effort}"
        if not available_raw_ids or suffixed in available_raw_ids:
            return suffixed, base_id, resolved_effort
    if available_raw_ids and base_id in available_raw_ids:
        return base_id, base_id, resolved_effort
    return (f"{base_id}-{resolved_effort}" if resolved_effort else base_id), base_id, resolved_effort


async def run_agy_command(args: List[str], stdin_text: Optional[str] = None, cwd: Optional[str] = None, timeout: int = 60) -> Tuple[int, str, str]:
    proc = await asyncio.create_subprocess_exec(
        *args,
        stdin=asyncio.subprocess.PIPE if stdin_text is not None else asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        cwd=cwd or None,
    )
    try:
        stdout_b, stderr_b = await asyncio.wait_for(
            proc.communicate(stdin_text.encode("utf-8") if stdin_text is not None else None),
            timeout=timeout,
        )
    except asyncio.TimeoutError:
        proc.kill()
        await proc.communicate()
        raise TimeoutError(f"Antigravity CLI timed out after {timeout}s")
    return proc.returncode or 0, stdout_b.decode("utf-8", "ignore"), stderr_b.decode("utf-8", "ignore")


async def fetch_agy_models(force: bool = False) -> Dict[str, Any]:
    agy_bin = find_agy_binary()
    if not agy_bin:
        return {
            "ok": True,
            "source": "fallback",
            "models": [
                {"id": k, **v}
                for k, v in KNOWN_MODEL_SPECS.items()
            ],
            "raw_ids": [],
        }

    now = time.time()
    if not force and _CACHE["models"] and (now - _CACHE["models_at"]) < 300:
        return _CACHE["models"]

    code, stdout, stderr = await run_agy_command([agy_bin, "models"], timeout=25)
    if code != 0 and not stdout.strip():
        return {"ok": False, "source": "agy-cli", "error": (stderr or stdout).strip()[:400], "models": [], "raw_ids": []}

    parsed = parse_agy_models_output(stdout)
    result = {
        "ok": True,
        "source": "agy-cli",
        "agy_version": get_agy_version(agy_bin),
        "fetched_at": int(now * 1000),
        **parsed,
    }
    _CACHE["models"] = result
    _CACHE["models_at"] = now
    return result


def parse_agy_usage_json(stdout: str) -> Dict[str, Any]:
    # `agy usage --json` emits a single JSON document (sometimes preceded by status lines)
    text = stdout.strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Invalid JSON from agy usage")
    raw = json.loads(text[start : end + 1])
    cmd_data = raw.get("command", {}).get("data", {})
    groups_out = []
    for g in cmd_data.get("groups", []):
        buckets_out = []
        for b in g.get("buckets", []):
            frac = b.get("remaining_fraction")
            pct = round(max(0.0, min(1.0, float(frac))) * 100) if frac is not None else None
            buckets_out.append(
                {
                    "id": b.get("id", ""),
                    "name": b.get("name", ""),
                    "window": b.get("window", ""),
                    "remaining_fraction": frac,
                    "remaining_pct": pct,
                    "reset_time": b.get("reset_time", ""),
                    "description": b.get("description", ""),
                }
            )
        groups_out.append(
            {
                "name": g.get("name", ""),
                "description": g.get("description", ""),
                "buckets": buckets_out,
            }
        )
    return {
        "ok": True,
        "source": "agy-cli",
        "description": cmd_data.get("description", ""),
        "groups": groups_out,
        "fetched_at": int(time.time() * 1000),
    }


async def fetch_agy_usage(force: bool = False) -> Dict[str, Any]:
    agy_bin = find_agy_binary()
    if not agy_bin:
        return {
            "ok": False,
            "source": "unavailable",
            "error": "Antigravity CLI (agy) is not installed on this bridge host; live plan quota unavailable.",
            "groups": [],
        }

    now = time.time()
    if not force and _CACHE["usage"] and (now - _CACHE["usage_at"]) < 20:
        return _CACHE["usage"]

    code, stdout, stderr = await run_agy_command([agy_bin, "usage", "--json"], timeout=25)
    if code != 0 and "{" not in stdout:
        return {"ok": False, "source": "agy-cli", "error": (stderr or stdout).strip()[:400], "groups": []}

    try:
        result = parse_agy_usage_json(stdout)
        result["agy_version"] = get_agy_version(agy_bin)
        _CACHE["usage"] = result
        _CACHE["usage_at"] = now
        return result
    except Exception as exc:
        return {"ok": False, "source": "agy-cli", "error": f"Failed to parse agy usage: {exc}", "groups": []}


@app.get("/health")
async def health():
    agy_bin = find_agy_binary()
    use_vertex = os.environ.get("USE_VERTEX_ADC", "").strip() == "1"
    backend = "agy-cli" if agy_bin else ("vertex-adc" if use_vertex else ("sdk" if HAS_AGY_SDK else "unconfigured"))
    return {
        "ok": True,
        "service": "gaeo-antigravity-bridge",
        "version": "2.0.0",
        "backend": backend,
        "agy_available": bool(agy_bin),
        "agy_version": get_agy_version(agy_bin) if agy_bin else "",
        "capabilities": {
            "real_models": bool(agy_bin),
            "thinking_effort": True,
            "live_usage": bool(agy_bin),
            "agent_tools": bool(agy_bin),
        },
    }


@app.get("/v1/models")
async def list_models(
    refresh: bool = Query(default=False),
    authorization: Optional[str] = Header(default=None),
):
    verify_auth(authorization)
    return await fetch_agy_models(force=refresh)


@app.get("/v1/usage")
async def get_usage(
    refresh: bool = Query(default=False),
    authorization: Optional[str] = Header(default=None),
):
    verify_auth(authorization)
    return await fetch_agy_usage(force=refresh)


def get_adc_access_token() -> Optional[str]:
    try:
        import google.auth
        import google.auth.transport.requests

        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        creds.refresh(google.auth.transport.requests.Request())
        if creds.token:
            return creds.token
    except Exception:
        pass
    try:
        out = subprocess.check_output(
            ["gcloud", "auth", "application-default", "print-access-token"],
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        tok = out.decode("utf-8", "ignore").strip()
        return tok or None
    except Exception:
        return None


def call_vertex_rest_adc(
    project: str,
    system_text: str,
    messages: List[ChatMessage],
    preferred_model: Optional[str] = None,
    effort: Optional[str] = None,
) -> dict:
    """Fallback Vertex AI REST path using VM ADC credentials with official thinkingLevel support."""
    access_token = get_adc_access_token()
    if not access_token:
        return {"ok": False, "error": "Could not obtain ADC access token on VM."}

    contents = [
        {
            "role": "model" if m.role == "assistant" else "user",
            "parts": [{"text": m.content}],
        }
        for m in messages[-12:]
    ]

    clean_pref = re.sub(r"^(antigravity|google|gemini)/", "", (preferred_model or "").strip(), flags=re.I)
    clean_pref = re.sub(r"-(low|medium|high|xhigh)$", "", clean_pref, flags=re.I)

    target_models = []
    if clean_pref and clean_pref.startswith("gemini-") and "orchestrator" not in clean_pref:
        target_models.append(("global", "v1beta1", clean_pref))
    for entry in [
        ("global", "v1beta1", "gemini-4-neon"),
        ("global", "v1beta1", "gemini-4-carbon"),
        ("global", "v1beta1", "gemini-4-hydrogen"),
        ("global", "v1", "gemini-3.8-flash"),
        ("global", "v1beta1", "gemini-3.5-flash-lite"),
    ]:
        if entry not in target_models:
            target_models.append(entry)

    last_rest_err = None
    for loc, api_ver, model_name in target_models:
        host = "aiplatform.googleapis.com" if loc == "global" else f"{loc}-aiplatform.googleapis.com"
        url = f"https://{host}/{api_ver}/projects/{project}/locations/{loc}/publishers/google/models/{model_name}:generateContent"

        body_obj: Dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_text}]},
            "contents": contents,
        }
        if effort:
            lvl = effort.strip().lower()
            if lvl == "xhigh" and model_name not in ("gemini-4-neon", "gemini-4-hydrogen"):
                lvl = "high"
            if lvl in ("minimal", "low", "medium", "high", "xhigh"):
                body_obj["generationConfig"] = {"thinkingConfig": {"thinkingLevel": lvl}}

        payload = json.dumps(body_obj).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                if text:
                    usage_meta = data.get("usageMetadata", {})
                    return {
                        "ok": True,
                        "backend": "vertex-adc",
                        "model": f"antigravity/{model_name}",
                        "effort": effort or "",
                        "text": text,
                        "usage": {
                            "input_tokens": usage_meta.get("promptTokenCount", 0),
                            "output_tokens": usage_meta.get("candidatesTokenCount", 0),
                            "thinking_tokens": usage_meta.get("thoughtsTokenCount", 0),
                            "total_tokens": usage_meta.get("totalTokenCount", 0),
                        },
                    }
        except urllib.error.HTTPError as he:
            try:
                last_rest_err = f"{model_name} ({loc}/{api_ver}) HTTP {he.code}: {he.read().decode('utf-8', 'ignore')[:300]}"
            except Exception:
                last_rest_err = f"{model_name} HTTP {he.code}"
            continue
        except Exception as ex:
            last_rest_err = str(ex)
            continue
    return {"ok": False, "error": f"Vertex REST failed: {last_rest_err}"}


def resolve_safe_cwd(requested_dir: Optional[str]) -> Optional[str]:
    candidate = (requested_dir or AGY_DEFAULT_CWD or "").strip()
    if not candidate:
        return None
    p = Path(candidate).expanduser().resolve()
    if not p.is_dir():
        return None
    roots_env = os.environ.get("AGY_WORKSPACE_ROOTS", "").strip()
    if roots_env:
        allowed = [Path(r.strip()).expanduser().resolve() for r in roots_env.split(os.pathsep) if r.strip()]
        if not any(p == root or root in p.parents for root in allowed):
            raise HTTPException(status_code=403, detail="workspace_dir is outside AGY_WORKSPACE_ROOTS.")
    return str(p)


async def run_agy_chat(req: ChatRequest, agy_bin: str) -> dict:
    models_info = await fetch_agy_models(force=False)
    raw_ids = models_info.get("raw_ids") or []
    cli_model, base_id, resolved_effort = resolve_agy_model_and_effort(req.model, req.effort, raw_ids)

    mode = (req.mode or "ask").strip().lower()
    is_resume = bool((req.conversation_id or "").strip())

    # If resuming an Antigravity conversation, only send the latest turn; otherwise include system + transcript.
    if is_resume and req.messages:
        prompt_text = req.messages[-1].content.strip()
    else:
        sections: List[str] = []
        if req.system and req.system.strip():
            sections.append(f"<system_context>\n{req.system.strip()}\n</system_context>")
        lines = []
        for m in req.messages[-12:]:
            speaker = "Assistant" if m.role == "assistant" else "User"
            lines.append(f"{speaker}: {m.content}")
        sections.append("\n\n".join(lines).strip())
        prompt_text = "\n\n".join(s for s in sections if s).strip()

    if not prompt_text:
        raise HTTPException(status_code=400, detail="Empty prompt.")

    cmd = [agy_bin, "--output-format", "json", "--model", cli_model]
    if resolved_effort:
        cmd.extend(["--effort", resolved_effort])

    if mode == "agent" and req.native_agent:
        cmd.extend(["--mode", "auto"])
        if AGY_AUTO_APPROVE:
            cmd.append("--dangerously-skip-permissions")
    elif mode == "plan":
        cmd.extend(["--mode", "plan"])
    else:
        # Ask or GAEO-tool-loop mode: keep read-only plan mode so GAEO controls remote GitHub tools safely
        cmd.extend(["--mode", "plan"])

    if is_resume:
        cmd.extend(["--conversation", req.conversation_id.strip()])

    cwd = resolve_safe_cwd(req.workspace_dir)
    if cwd:
        cmd.extend(["--add-dir", cwd])

    # Pass prompt via -p when short, or via stdin when long (Windows 8191-char command line limit)
    use_stdin = len(prompt_text) > 5500
    if use_stdin:
        cmd.extend(["-p", "Follow the full instructions and conversation provided on standard input."])
    else:
        cmd.extend(["-p", prompt_text])

    code, stdout, stderr = await run_agy_command(
        cmd,
        stdin_text=prompt_text if use_stdin else None,
        cwd=cwd,
        timeout=AGY_TIMEOUT_SECONDS,
    )

    # Invalidate usage cache so GAEO immediately sees updated real quota on next sync
    _CACHE["usage"] = None
    _CACHE["usage_at"] = 0.0

    # Parse JSON output from `agy --output-format json`
    text_out = stdout.strip()
    start = text_out.find("{")
    end = text_out.rfind("}")
    if start != -1 and end > start:
        try:
            data = json.loads(text_out[start : end + 1])
            status = str(data.get("status", "")).upper()
            reply_text = (data.get("response") or data.get("text") or "").strip()
            if status in ("ERROR", "FAILED") and not reply_text:
                return {"ok": False, "backend": "agy-cli", "error": data.get("error") or stderr.strip() or "Antigravity CLI failed."}
            return {
                "ok": True,
                "backend": "agy-cli",
                "model": f"antigravity/{base_id}",
                "cli_model": cli_model,
                "effort": resolved_effort,
                "text": reply_text or "No response.",
                "conversation_id": data.get("conversation_id", ""),
                "duration_seconds": data.get("duration_seconds", 0),
                "num_turns": data.get("num_turns", 1),
                "usage": data.get("usage", {}),
            }
        except json.JSONDecodeError:
            pass

    if code != 0:
        err_msg = (stderr or stdout).strip()[:500] or f"agy exited with code {code}"
        return {"ok": False, "backend": "agy-cli", "error": err_msg}

    return {
        "ok": True,
        "backend": "agy-cli",
        "model": f"antigravity/{base_id}",
        "cli_model": cli_model,
        "effort": resolved_effort,
        "text": text_out or "No response.",
        "conversation_id": "",
        "usage": {},
    }


@app.post("/v1/chat")
async def chat(req: ChatRequest, authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)

    if not req.messages:
        raise HTTPException(status_code=400, detail="Empty messages list.")

    # Primary Path: Real Antigravity CLI (`agy`) using your signed-in account, real models & effort
    agy_bin = find_agy_binary()
    prefer_vertex = os.environ.get("FORCE_VERTEX_ADC", "").strip() == "1"
    if agy_bin and not prefer_vertex:
        try:
            return await run_agy_chat(req, agy_bin)
        except Exception as exc:
            return {"ok": False, "backend": "agy-cli", "error": f"Antigravity CLI error: {exc}"}

    # Fallback Path 1: Vertex AI REST via ADC (honoring requested model & thinkingLevel)
    base_system = (
        req.system.strip()
        if req.system
        else "You are GAEO, Ricksmer's personal AI assistant. Answer concisely and honestly."
    )
    use_vertex_adc = os.environ.get("USE_VERTEX_ADC", "").strip() == "1"
    gcp_project = os.environ.get("GCP_PROJECT", "").strip()
    gcp_location = os.environ.get("GCP_LOCATION", "global").strip() or "global"
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()

    if use_vertex_adc and gcp_project and os.environ.get("PREFER_SDK_FIRST", "") != "1":
        return call_vertex_rest_adc(gcp_project, base_system, req.messages, req.model, req.effort)

    # Fallback Path 2: Official google-antigravity Python SDK
    if not HAS_AGY_SDK or Agent is None or LocalAgentConfig is None:
        return {
            "ok": False,
            "error": "Neither Antigravity CLI (`agy`) nor `google-antigravity` SDK is available on this bridge host.",
        }

    lines = [f"{'Assistant' if m.role == 'assistant' else 'User'}: {m.content}" for m in req.messages[-12:]]
    prompt = "\n\n".join(lines).strip()
    clean_req_model = re.sub(r"^(antigravity|google|gemini)/", "", (req.model or "").strip(), flags=re.I)
    clean_req_model = re.sub(r"-(low|medium|high|xhigh)$", "", clean_req_model, flags=re.I)

    candidate_models = [
        m for m in dict.fromkeys([
            clean_req_model if clean_req_model.startswith("gemini-") else "",
            DEFAULT_AGY_MODEL,
            "gemini-4-neon",
            "gemini-4-carbon",
            "gemini-4-hydrogen",
            "gemini-3.8-flash",
        ]) if m
    ]
    vertex_locations = list(dict.fromkeys(["global", gcp_location, "us-central1"]))

    last_err = None
    attempts = (
        [(m, loc) for loc in vertex_locations for m in candidate_models]
        if (use_vertex_adc and gcp_project)
        else [(m, None) for m in candidate_models]
    )
    for model_name, loc in attempts:
        if use_vertex_adc and gcp_project:
            config = LocalAgentConfig(
                model=model_name,
                vertex=True,
                project=gcp_project,
                location=loc,
                system_instructions=base_system,
            )
        elif gemini_key:
            config = LocalAgentConfig(
                model=model_name,
                api_key=gemini_key,
                system_instructions=base_system,
            )
        else:
            config = LocalAgentConfig(
                model=model_name,
                system_instructions=base_system,
            )

        chunks: List[str] = []
        try:
            async with Agent(config) as agent:
                response = await agent.chat(prompt)
                async for token in response:
                    chunks.append(str(token))
            reply_text = "".join(chunks).strip() or "No response."
            return {
                "ok": True,
                "backend": "sdk",
                "model": f"antigravity/{model_name}",
                "effort": req.effort or "",
                "text": reply_text,
            }
        except Exception as exc:
            last_err = str(exc)
            if any(code in last_err for code in ("402", "403", "404", "429", "503", "RESOURCE_EXHAUSTED", "PERMISSION_DENIED")):
                continue
            break

    return {"ok": False, "error": f"Antigravity SDK error: {last_err}"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8787"))
    uvicorn.run(app, host="127.0.0.1", port=port)
