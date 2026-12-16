#!/usr/bin/env bash
set -euo pipefail

# One-command setup for Google Cloud Always Free e2-micro (Ubuntu 22.04/24.04)
APP_DIR="$HOME/gaeo-antigravity-bridge"
mkdir -p "$APP_DIR"
cp -f "$(dirname "$0")/antigravity_bridge.py" "$APP_DIR/"
cp -f "$(dirname "$0")/antigravity_bridge.mjs" "$APP_DIR/"
cp -f "$(dirname "$0")/requirements.txt" "$APP_DIR/"

echo "[1/5] Installing Python venv & curl..."
sudo apt-get update -y
sudo apt-get install -y python3-venv python3-pip curl

echo "[2/5] Creating virtual environment & installing official google-antigravity SDK..."
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install --upgrade pip
"$APP_DIR/.venv/bin/pip" install -r "$APP_DIR/requirements.txt"

echo "[3/5] Generating private GAEO_BRIDGE_TOKEN..."
TOKEN_FILE="$APP_DIR/.bridge_token"
if [ ! -f "$TOKEN_FILE" ]; then
  python3 -c "import secrets; print(secrets.token_urlsafe(32))" > "$TOKEN_FILE"
  chmod 600 "$TOKEN_FILE"
fi
BRIDGE_TOKEN="$(cat "$TOKEN_FILE")"

echo "[4/5] Installing Cloudflare Tunnel (cloudflared) for free HTTPS..."
if ! command -v cloudflared >/dev/null 2>&1; then
  curl -fsSL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o /tmp/cloudflared.deb
  sudo dpkg -i /tmp/cloudflared.deb
  rm -f /tmp/cloudflared.deb
fi

echo "[5/5] Creating 24/7 systemd service (gaeo-antigravity)..."
SERVICE_FILE="/etc/systemd/system/gaeo-antigravity.service"
sudo tee "$SERVICE_FILE" >/dev/null <<EOF
[Unit]
Description=GAEO Antigravity Pro Bridge
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
Environment="GAEO_BRIDGE_TOKEN=$BRIDGE_TOKEN"
Environment="PORT=8787"
ExecStart=$APP_DIR/.venv/bin/uvicorn antigravity_bridge:app --host 127.0.0.1 --port 8787
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now gaeo-antigravity.service

echo ""
echo "============================================================"
echo " GAEO Antigravity Bridge is running on http://127.0.0.1:8787"
echo "============================================================"
echo " Your private Bridge Token (paste in GAEO Settings -> AI):"
echo "   $BRIDGE_TOKEN"
echo ""
echo " Next steps:"
echo "   1) Sign into Antigravity once on this VM (run: agy)"
echo "   2) Start a free HTTPS tunnel:"
echo "        cloudflared tunnel --url http://127.0.0.1:8787"
echo "      (Or create a named Cloudflare Tunnel for a permanent URL)"
echo "   3) Paste the https://... URL + Bridge Token in GAEO Settings -> AI."
echo "============================================================"
