# One-command launcher for GAEO <-> Real Antigravity Bridge on Windows (Zero Python needed!)
# Uses Node.js + your signed-in Antigravity CLI (`~/.gemini/bin/agy.exe`)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TokenFile = Join-Path $ScriptDir ".bridge_token"

if ($env:GAEO_BRIDGE_PASSWORD) {
  $BridgeSecret = $env:GAEO_BRIDGE_PASSWORD.Trim()
  $SecretKind = "Custom Password (GAEO_BRIDGE_PASSWORD)"
} else {
  if (-not (Test-Path $TokenFile)) {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $tok = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
    Set-Content -Path $TokenFile -Value $tok -NoNewline
  }
  $BridgeSecret = (Get-Content -Path $TokenFile -Raw).Trim()
  $env:GAEO_BRIDGE_TOKEN = $BridgeSecret
  $SecretKind = "Auto Token (.bridge_token)"
}

if (-not $env:PORT) { $env:PORT = "8787" }
if (-not $env:AGY_AUTO_APPROVE) { $env:AGY_AUTO_APPROVE = "0" }

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host " GAEO Real Antigravity Bridge (v2.0 · Node.js + agy CLI)" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host " Local URL:  http://127.0.0.1:$($env:PORT)"
Write-Host " Auth Mode:  $SecretKind"
if (-not $env:GAEO_BRIDGE_PASSWORD) {
  Write-Host " Pass/Token: $BridgeSecret" -ForegroundColor Yellow
  Write-Host " Tip: Set `$env:GAEO_BRIDGE_PASSWORD = 'your-password' to use a simple password instead." -ForegroundColor DarkGray
}
Write-Host ""
Write-Host " For phone access (iPhone 15), run in a second terminal:"
Write-Host "   cloudflared tunnel --url http://127.0.0.1:$($env:PORT)" -ForegroundColor Cyan
Write-Host " Then paste the https://... URL & Password in GAEO -> Settings -> AI."
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""

node (Join-Path $ScriptDir "antigravity_bridge.mjs")
