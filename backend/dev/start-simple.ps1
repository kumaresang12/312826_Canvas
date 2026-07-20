# Start the simple local AgentCore API server (no Docker).
# Usage:
#   cd backend
#   .\dev\start-simple.ps1

$ErrorActionPreference = "Stop"
$BackendRoot = Split-Path -Parent $PSScriptRoot
Set-Location $BackendRoot

Write-Host "==> Backend root: $BackendRoot"

# 1) Create .env from example if missing
if (-not (Test-Path ".env")) {
    if (Test-Path ".env.example") {
        Copy-Item ".env.example" ".env"
        Write-Host "==> Created .env from .env.example - edit AWS keys + AGENTCORE_EXECUTION_ROLE_ARN"
    } else {
        New-Item -Path ".env" -ItemType File | Out-Null
        Write-Host "==> Created empty .env"
    }
}

# Ensure critical local defaults are present (append if missing)
function Ensure-EnvLine([string]$Key, [string]$Value) {
    $content = Get-Content ".env" -Raw -ErrorAction SilentlyContinue
    if ($null -eq $content) { $content = "" }
    if ($content -notmatch "(?m)^$Key=") {
        Add-Content ".env" "`n$Key=$Value"
        Write-Host "==> Added $Key to .env"
    }
}

Ensure-EnvLine "DEBUG" "true"
Ensure-EnvLine "ENVIRONMENT" "dev"
Ensure-EnvLine "APP_NAME" "canvas-simple"
Ensure-EnvLine "VERSION" "0.1.0"
Ensure-EnvLine "LOG_LEVEL" "INFO"
Ensure-EnvLine "SERVER_HOST" "0.0.0.0"
Ensure-EnvLine "SERVER_PORT" "8000"
Ensure-EnvLine "AWS_REGION" "us-east-1"
Ensure-EnvLine "AGENTCORE_EXECUTION_ROLE_ARN" "arn:aws:iam::787673060237:role/bedrockagentcoreruntime"
Ensure-EnvLine "AGENTCORE_NETWORK_MODE" "PUBLIC"
Ensure-EnvLine "VALID_API_KEYS" "local-docs-key"
# Do NOT put SIMPLE_* in .env — Canvas Settings() forbids unknown env keys.

# 2) venv
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    Write-Host "==> Creating .venv ..."
    python -m venv .venv
}

$Py = Join-Path $BackendRoot ".venv\Scripts\python.exe"
$Pip = Join-Path $BackendRoot ".venv\Scripts\pip.exe"

Write-Host "==> Installing simple-server dependencies ..."
& $Pip install --upgrade pip
& $Pip install -r (Join-Path $PSScriptRoot "requirements-simple.txt")

# 3) Run
$env:PYTHONPATH = (Join-Path $BackendRoot "src")
$env:ROOT_PATH = ""

Write-Host ""
Write-Host "============================================"
Write-Host " Simple server starting on http://localhost:8000"
Write-Host " Tester: http://localhost:8000/dev/agent-build-tester.html"
Write-Host " Bearer token for local test:  dev-token"
Write-Host "============================================"
Write-Host ""
Write-Host "Make sure .env has:"
Write-Host "  AWS_ACCESS_KEY_ID=..."
Write-Host "  AWS_SECRET_ACCESS_KEY=..."
Write-Host "  AGENTCORE_EXECUTION_ROLE_ARN=arn:aws:iam::787673060237:role/bedrockagentcoreruntime"
Write-Host ""

$SimpleServer = Join-Path $PSScriptRoot "simple_server.py"
& $Py $SimpleServer
