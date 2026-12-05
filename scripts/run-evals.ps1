#!/usr/bin/env pwsh
# run-evals.ps1 - the eval script of the My Secure by Design promotion target (scripts/promotion/promotion-targets.json, T-3410): it runs the skill's own checker
# selftest (Node) and returns its exit code, 0 only when every assertion passes. The promotion command runs it from the repository root; it needs no network and writes nothing
# outside a temp folder the selftest makes itself. ASCII only; pwsh 7.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$skillDir = Split-Path -Parent $PSScriptRoot
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Output 'run-evals: node is not on the path, so the checker selftest did not run'
    exit 2
}
& $node.Source (Join-Path $skillDir 'scripts/check-output.selftest.mjs')
exit $LASTEXITCODE
