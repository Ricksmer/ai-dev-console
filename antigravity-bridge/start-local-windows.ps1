# One-command launcher for GAEO <-> Real Antigravity Bridge on Windows (Zero Python needed!)
# Uses Node.js + your signed-in Antigravity CLI (`~/.gemini/bin/agy.exe`)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TokenFile = Join-Path $ScriptDir ".bridge_token"

if (-not (Test-Path $TokenFile)) {
  $bytes = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $tok = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
  Set-Content -Path $TokenFile -Value $tok -NoNewline
}
$BridgeToken = (Get-Content -Path $TokenFile -Raw).Trim()

$env:GAEO_BRIDGE_TOKEN = $BridgeToken
if (-not $env:PORT) { $env:PORT = "8787" }
if (-not $env:AGY_AUTO_APPROVE) { $env:AGY_AUTO_APPROVE = "0" }

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host " GAEO Real Antigravity Bridge (v2.0 · Node.js + agy CLI)" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host " Local URL:    http://127.0.0.1:$($env:PORT)"
Write-Host " Bridge Token: $BridgeToken" -ForegroundColor Yellow
Write-Host ""
Write-Host " For phone access (iPhone 15), run in a second terminal:"
Write-Host "   cloudflared tunnel --url http://127.0.0.1:$($env:PORT)" -ForegroundColor Cyan
Write-Host " Then paste the https://... URL & Bridge Token in GAEO -> Settings -> AI."
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""

node (Join-Path $ScriptDir "antigravity_bridge.mjs")
