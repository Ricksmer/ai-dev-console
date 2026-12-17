# GAEO <-> Real Antigravity Bridge (v2.0)

Connect GAEO directly to your **real signed-in Antigravity CLI (`agy`)** so GAEO uses:
- **Actual Antigravity models:** Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen, Orchestrator (Neon / Carbon / Argon), Claude Opus 5.5, and Claude Sonnet 5.5
- **Real Thinking Effort controls:** `low`, `medium`, `high`, and `xhigh` (Extra High)
- **Live Plan Quota Sync:** pulls your exact 5-hour and weekly remaining percentages + reset timers via `agy usage --json`
- **Real Antigravity Agent Autonomy:** full tool use, planning (`--mode plan`), and execution (`--mode auto`) with multi-turn `--conversation` continuity

---

## Option A — Quickest on Your Windows PC (Zero Python Installs!)

Your Windows PC already has `agy.exe` signed in (`~/.gemini/bin/agy.exe`) and Node.js installed:

```powershell
cd antigravity-bridge
.\start-local-windows.ps1
```

This prints your private `GAEO_BRIDGE_TOKEN` and listens on `http://127.0.0.1:8787`.

To use GAEO from your **iPhone 15** over HTTPS, open a second terminal and run:

```powershell
cloudflared tunnel --url http://127.0.0.1:8787
```

Then open **GAEO → Settings → AI**:
1. Paste your **Bridge URL** (`https://xxxx.trycloudflare.com` or `http://127.0.0.1:8787` on desktop)
2. Paste your **Bridge Token**
3. Tap **Save** — GAEO immediately syncs your live Antigravity models & real 5h/weekly quota!

*(Set `$env:AGY_AUTO_APPROVE = "1"` before starting only if you want hands-free tool approval in remote Agent mode.)*

---

## Option B — 24/7 Google Cloud Always Free `e2-micro` VM

Run the bridge 24/7 on a **\$0/month Google Cloud Always Free VM** so your iPhone 15 can reach Antigravity even when your laptop is off.

1. In Google Cloud Console → Compute Engine → VM instances:
   - **Region:** `us-central1`, `us-west1`, or `us-east1` (required for Always Free)
   - **Machine type:** `e2-micro`
   - **Boot disk:** Ubuntu 24.04 LTS, **Standard persistent disk**, **30 GB**
2. Click **SSH** on the VM and run:
   ```bash
   git clone https://github.com/Ricksmer/ai-dev-console.git
   cd ai-dev-console/antigravity-bridge
   chmod +x setup-gcp.sh
   ./setup-gcp.sh
   ```
   *(Installs Node.js 20, `agy` CLI, `cloudflared`, and starts both `gaeo-antigravity.service` and `gaeo-bridge-tunnel.service` 24/7 via `systemd` — then prints your live `https://...trycloudflare.com` URL and `GAEO_BRIDGE_TOKEN`.)*
3. Sign into Antigravity once on the VM (`export PATH="$HOME/.local/bin:$PATH" && agy`), complete Google sign-in, then press `Ctrl+D` twice.
4. Paste the printed HTTPS URL and Bridge Token into **GAEO → Settings → AI** and tap **Test & Sync** (or **Save**).

---

## Bridge API Endpoints

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | None | Bridge status, version, `agy` CLI detection & capabilities |
| `GET /v1/models` | Bearer | Live models & supported effort levels from `agy models` |
| `GET /v1/usage` | Bearer | Live 5-hour & weekly plan quota remaining % + reset times from `agy usage --json` |
| `POST /v1/chat` | Bearer | Execute a prompt via `agy -p --model ... --effort ... --mode ... --output-format json` |
