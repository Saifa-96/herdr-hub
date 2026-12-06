# Run from PowerShell:
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1

$ErrorActionPreference = "Stop"

$HubDir = Split-Path -Parent $PSScriptRoot
$EnvVars = [ordered]@{
  HERDR_APP_HOME     = Join-Path $HubDir "herdr-app"
  PI_CODING_AGENT_DIR = Join-Path $HubDir "agents\pi"
  CODEX_HOME          = Join-Path $HubDir "agents\codex"
}

foreach ($entry in $EnvVars.GetEnumerator()) {
  [System.Environment]::SetEnvironmentVariable($entry.Key, $entry.Value, "User")
  [System.Environment]::SetEnvironmentVariable($entry.Key, $entry.Value, "Process")
  Write-Host "[env] $($entry.Key)=$($entry.Value)"
}

$PiDir = $EnvVars["PI_CODING_AGENT_DIR"]
$CodexDir = $EnvVars["CODEX_HOME"]
$HerdrAppDir = $EnvVars["HERDR_APP_HOME"]
New-Item -ItemType Directory -Force -Path $PiDir, $CodexDir, $HerdrAppDir | Out-Null

function Invoke-Checked {
  param(
    [Parameter(Mandatory = $true)][string]$Command,
    [string[]]$Arguments = @()
  )
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed (exit $LASTEXITCODE): $Command $($Arguments -join ' ')"
  }
}

# --- Pi ---
if (Get-Command pi -ErrorAction SilentlyContinue) {
  Write-Host "[pi] syncing packages under $PiDir"
  if ((Test-Path (Join-Path $PiDir "package.json")) -and (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    Push-Location $PiDir
    try {
      Invoke-Checked pnpm @("install")
    } finally {
      Pop-Location
    }
  }
  if (Test-Path (Join-Path $PiDir "settings.json")) {
    Invoke-Checked pi @("update")
  }
  $McpExample = Join-Path $PiDir "mcp.json.example"
  $McpFile = Join-Path $PiDir "mcp.json"
  if ((Test-Path $McpExample) -and -not (Test-Path $McpFile)) {
    Write-Host "[pi] hint: copy $McpExample to mcp.json and fill in your keys"
  }
} else {
  Write-Host "[pi] skipped (not found on PATH)"
}

Write-Host "Done. Reopen your terminal and restart Herdr App from the refreshed environment to use the updated User environment variables."
