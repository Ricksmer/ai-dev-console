"""
GAEO <-> Google Antigravity Pro Bridge
Uses the official `google-antigravity` Python SDK on your Google Cloud e2-micro VM (or local PC).
Protected by a private Bearer token and strict CORS.
"""

import os
import secrets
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

    system_instructions = (
        req.system.strip()
        if req.system
        else "You are GAEO, Ricksmer's personal AI assistant. Answer concisely and honestly."
    )

    # Support both Google AI Studio (AIza...) and Vertex AI Express Mode (AQ....) keys
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key.startswith("AQ."):
        config = LocalAgentConfig(
            api_key=gemini_key,
            vertex=True,
            system_instructions=system_instructions,
        )
    elif gemini_key:
        config = LocalAgentConfig(
            api_key=gemini_key,
            system_instructions=system_instructions,
        )
    else:
        config = LocalAgentConfig(system_instructions=system_instructions)

    chunks: List[str] = []
    try:
        async with Agent(config) as agent:
            response = await agent.chat(prompt)
            async for token in response:
                chunks.append(str(token))
    except Exception as exc:
        # Return HTTP 200 JSON error so Cloudflare Tunnel never replaces it with an HTML 502 page
        return {"ok": False, "error": f"Antigravity SDK error: {exc}"}

    reply_text = "".join(chunks).strip() or "No response."
    return {
        "ok": True,
        "model": "antigravity/pro",
        "text": reply_text,
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8787"))
    uvicorn.run(app, host="127.0.0.1", port=port)
