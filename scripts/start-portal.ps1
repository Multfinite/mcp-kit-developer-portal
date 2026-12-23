# Starts the MCP Kit developer portal and keeps it alive.
# Used by the Windows logon task "Multfinite-MCPKit-portal".
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# The portal is published at the site root on this stand. Set
# MCPKIT_PORTAL_BASE to a prefix (e.g. /portal) for other deployments.
if ($null -eq $env:MCPKIT_PORTAL_BASE) { $env:MCPKIT_PORTAL_BASE = '' }

$node = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $node) { $node = 'W:\Program Files\nodejs\node.exe' }

$log = Join-Path $root 'portal.log'
while ($true) {
    "[$(Get-Date -Format o)] starting portal (base=$($env:MCPKIT_PORTAL_BASE))" |
        Out-File -LiteralPath $log -Append -Encoding utf8
    & $node server/index.mjs 2>&1 | Out-File -LiteralPath $log -Append -Encoding utf8
    "[$(Get-Date -Format o)] portal exited with $LASTEXITCODE, restarting in 5s" |
        Out-File -LiteralPath $log -Append -Encoding utf8
    Start-Sleep -Seconds 5
}
