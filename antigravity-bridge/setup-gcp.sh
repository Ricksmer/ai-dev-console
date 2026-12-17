#!/usr/bin/env bash
set -euo pipefail

# One-command 24/7 setup for Google Cloud Always Free e2-micro (or any Ubuntu/Debian VM)
# Runs zero-dependency Node.js antigravity_bridge.mjs + official `agy` CLI + 24/7 cloudflared HTTPS tunnel.

APP_DIR="$HOME/gaeo-antigravity-bridge"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$APP_DIR"
cp -f "$SCRIPT_DIR/antigravity_bridge.mjs" "$APP_DIR/"

echo "[1/6] Installing Node.js 20 LTS & utilities..."
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates gnupg git
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/^v//' | cut -d. -f1)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "[2/6] Installing official Antigravity CLI (agy)..."
export PATH="$HOME/.local/bin:$HOME/.gemini/bin:$PATH"
if ! command -v agy >/dev/null 2>&1; then
  curl -fsSL https://antigravity.google/cli/install.sh | bash
fi
AGY_BIN="$(command -v agy || echo "$HOME/.local/bin/agy")"

echo "[3/6] Configuring private GAEO_BRIDGE_TOKEN..."
TOKEN_FILE="$APP_DIR/.bridge_token"
if [ -n "${GAEO_BRIDGE_TOKEN:-}" ]; then
  printf '%s' "$GAEO_BRIDGE_TOKEN" > "$TOKEN_FILE"
  chmod 600 "$TOKEN_FILE"
elif [ ! -f "$TOKEN_FILE" ]; then
  node -e "process.stdout.write(require('crypto').randomBytes(24).toString('base64url'))" > "$TOKEN_FILE"
  chmod 600 "$TOKEN_FILE"
fi
BRIDGE_TOKEN="$(cat "$TOKEN_FILE")"

echo "[4/6] Installing Cloudflare Tunnel (cloudflared)..."
if ! command -v cloudflared >/dev/null 2>&1; then
  ARCH="$(dpkg --print-architecture)"
  curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${ARCH}.deb" -o /tmp/cloudflared.deb
  sudo dpkg -i /tmp/cloudflared.deb
  rm -f /tmp/cloudflared.deb
fi

echo "[5/6] Creating 24/7 systemd service (gaeo-antigravity)..."
NODE_BIN="$(command -v node)"
sudo tee /etc/systemd/system/gaeo-antigravity.service >/dev/null <<EOF
[Unit]
Description=GAEO Real Antigravity Bridge (Node.js + agy CLI)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$APP_DIR
Environment="HOME=$HOME"
Environment="PATH=$HOME/.local/bin:$HOME/.gemini/bin:/usr/local/bin:/usr/bin:/bin"
Environment="AGY_BIN=$AGY_BIN"
Environment="GAEO_BRIDGE_TOKEN=$BRIDGE_TOKEN"
Environment="PORT=8787"
Environment="HOST=127.0.0.1"
ExecStart=$NODE_BIN $APP_DIR/antigravity_bridge.mjs
Restart=always
RestartSec=4

[Install]
WantedBy=multi-user.target
EOF

echo "[6/6] Creating 24/7 HTTPS Tunnel service (gaeo-bridge-tunnel)..."
CF_BIN="$(command -v cloudflared)"
if [ -n "${CF_TUNNEL_TOKEN:-}" ]; then
  TUNNEL_EXEC="$CF_BIN tunnel --no-autoupdate run --token $CF_TUNNEL_TOKEN"
else
  TUNNEL_EXEC="$CF_BIN tunnel --no-autoupdate --url http://127.0.0.1:8787"
fi

sudo tee /etc/systemd/system/gaeo-bridge-tunnel.service >/dev/null <<EOF
[Unit]
Description=GAEO Antigravity Bridge HTTPS Tunnel (cloudflared)
After=network-online.target gaeo-antigravity.service
Wants=network-online.target

[Service]
Type=simple
User=$USER
ExecStart=$TUNNEL_EXEC
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable gaeo-antigravity.service
sudo systemctl restart gaeo-antigravity.service
sudo systemctl enable --now gaeo-bridge-tunnel.service

sleep 4
TUNNEL_URL=""
if [ -z "${CF_TUNNEL_TOKEN:-}" ]; then
  TUNNEL_URL="$(journalctl -u gaeo-bridge-tunnel.service -n 50 --no-pager 2>/dev/null | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -n 1 || true)"
fi

echo ""
echo "============================================================"
echo " GAEO Antigravity Bridge is LIVE 24/7!"
echo "============================================================"
echo " Local health: http://127.0.0.1:8787/health"
if [ -n "$TUNNEL_URL" ]; then
  echo " Public HTTPS URL (paste in GAEO -> Settings -> AI):"
  echo "   $TUNNEL_URL"
else
  echo " Check your HTTPS URL anytime with:"
  echo "   journalctl -u gaeo-bridge-tunnel.service -n 50 --no-pager | grep trycloudflare"
fi
echo ""
echo " Private Bridge Token:"
echo "   $BRIDGE_TOKEN"
echo ""
echo " FINAL ONE-TIME STEP Ã¢â‚¬â€ Sign into Antigravity on this VM:"
echo "   export PATH=\"\$HOME/.local/bin:\$PATH\""
echo "   agy"
echo "   (Complete the Google login URL in your browser, then press Ctrl+D twice)"
echo "   Then verify: curl -s http://127.0.0.1:8787/health"
echo "============================================================"
