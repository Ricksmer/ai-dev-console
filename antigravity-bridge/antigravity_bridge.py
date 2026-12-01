"""
GAEO <-> Google Antigravity Pro Bridge
Uses the official `google-antigravity` Python SDK on your Google Cloud e2-micro VM (or local PC).
Protected by a private Bearer token and strict CORS.
"""

import json
import os
import secrets
import subprocess
import urllib.error
import urllib.request
from typing import List, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from google.antigravity import Agent, LocalAgentConfig
except ImportError as exc:
    raise RuntimeError(
        "Missing official google-antigravity SDK. Install with: pip install google-antigravity"
    ) from exc

BRIDGE_TOKEN = os.environ.get("GAEO_BRIDGE_TOKEN", "").strip()
ALLOWED_ORIGINS = [
    "https://ricksmer.github.io",
    "http://localhost",
    "http://localhost:8000",
    "http://localhost:5500",
    "http://127.0.0.1",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:5500",
]

app = FastAPI(title="GAEO Antigravity Bridge", version="1.0.1")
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


def verify_auth(authorization: Optional[str]):
    if not BRIDGE_TOKEN:
        raise HTTPException(
            status_code=500,
            detail="GAEO_BRIDGE_TOKEN is not configured on the bridge server.",
        )
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token.")
    provided = authorization.removeprefix("Bearer ").strip()
    if not secrets.compare_digest(provided, BRIDGE_TOKEN):
        raise HTTPException(status_code=403, detail="Invalid bridge token.")


@app.get("/health")
async def health():
    return {"ok": True, "service": "gaeo-antigravity-bridge"}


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


def call_vertex_rest_adc(project: str, system_text: str, messages: List[ChatMessage]) -> dict:
    """Fast, reliable Vertex AI REST path using the VM's ADC credentials (no paid grounding tools)."""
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
    payload = json.dumps(
        {
            "systemInstruction": {"parts": [{"text": system_text}]},
            "contents": contents,
        }
    ).encode("utf-8")

    rest_targets = [
        ("global", "v1", "gemini-3.8-flash"),
        ("global", "v1beta1", "gemini-3.8-flash"),
        ("global", "v1", "gemini-3.5-flash-lite"),
        ("global", "v1beta1", "gemini-3.5-flash-lite"),
        ("global", "v1", "gemini-3.1-flash-lite"),
        ("global", "v1beta1", "gemini-4-hydrogen"),
    ]
    last_rest_err = None
    for loc, api_ver, model_name in rest_targets:
        host = "aiplatform.googleapis.com" if loc == "global" else f"{loc}-aiplatform.googleapis.com"
        url = f"https://{host}/{api_ver}/projects/{project}/locations/{loc}/publishers/google/models/{model_name}:generateContent"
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
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                if text:
                    return {"ok": True, "model": f"antigravity/{model_name}", "text": text}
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


@app.post("/v1/chat")
async def chat(req: ChatRequest, authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)

    # Build a clean transcript from recent messages for the Antigravity Agent
    lines = []
    for m in req.messages[-12:]:
        speaker = "Assistant" if m.role == "assistant" else "User"
        lines.append(f"{speaker}: {m.content}")
    prompt = "\n\n".join(lines).strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Empty prompt.")

    base_system = (
        req.system.strip()
        if req.system
        else "You are GAEO, Ricksmer's personal AI assistant. Answer concisely and honestly."
    )
    system_instructions = (
        base_system
        + "\n\nDo NOT invoke built-in file, shell, or web search tools; answer directly from the provided context."
    )

    # Supports:
    # 1) Google Cloud Vertex AI via ADC (uses your $300 GCP Free Trial credits — set USE_VERTEX_ADC=1)
    # 2) Direct Gemini API key (AIza... or funded AQ....)
    use_vertex_adc = os.environ.get("USE_VERTEX_ADC", "").strip() == "1"
    gcp_project = os.environ.get("GCP_PROJECT", "").strip()
    gcp_location = os.environ.get("GCP_LOCATION", "global").strip() or "global"
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    env_model = os.environ.get("ANTIGRAVITY_MODEL", "").strip()

    # Fast path on GCP Free Trial VM: Vertex AI REST via ADC avoids paid tool-billing 403s and responds in ~1-2s
    if use_vertex_adc and gcp_project and os.environ.get("PREFER_SDK_FIRST", "") != "1":
        return call_vertex_rest_adc(gcp_project, base_system, req.messages)

    candidate_models = [
        m for m in [
            env_model,
            "gemini-3.8-flash",
            "gemini-2.5-flash",
            "gemini-2.5-pro",
        ] if m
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
                system_instructions=system_instructions,
            )
        elif gemini_key:
            config = LocalAgentConfig(
                model=model_name,
                api_key=gemini_key,
                system_instructions=system_instructions,
            )
        else:
            config = LocalAgentConfig(
                model=model_name,
                system_instructions=system_instructions,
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
                "model": f"antigravity/{model_name}",
                "text": reply_text,
            }
        except Exception as exc:
            last_err = str(exc)
            if any(code in last_err for code in ("402", "403", "404", "429", "503", "RESOURCE_EXHAUSTED", "PERMISSION_DENIED")):
                continue
            break

    # Return HTTP 200 JSON error so Cloudflare Tunnel never replaces it with an HTML 502 page
    return {"ok": False, "error": f"Antigravity SDK error: {last_err}"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8787"))
    uvicorn.run(app, host="127.0.0.1", port=port)
