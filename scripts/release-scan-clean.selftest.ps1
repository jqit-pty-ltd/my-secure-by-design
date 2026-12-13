<#
  release-scan-clean.selftest.ps1 - Runs the Internal-level declassification scan over the
  promoted file set of the my-secure-by-design target and asserts zero findings per group.
  Prints counts only: never a matched value, a matched name or a client name.
  The scan needs the estate profile and the client list, which are the architect's machine settings.
  Without them the scan exits 2 (cannot vouch), and every row fails closed.
  Exit 0 = all rows pass. Exit 1 = at least one row fails.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\..\..\..')).ProviderPath
$scan = Join-Path $root 'scripts\declassification\declassification-scan.ps1'
$registryPath = Join-Path $root 'scripts\promotion\promotion-targets.json'
. (Join-Path $root 'scripts\promotion\promote-lib.ps1')

$pass = 0; $fail = 0
function Check([bool]$Ok, [string]$Name) {
    if ($Ok) { $script:pass++; Write-Host "  ok   $Name" }
    else { $script:fail++; Write-Host "  FAIL $Name" }
}

# the promoted set: the same tracked files the promotion copies, at the committed head
$reg = Read-PromotionRegistry -Path $registryPath
$entry = Get-PromotionTarget -Registry $reg -Name 'my-secure-by-design'
$head = (& git -C $root rev-parse HEAD).Trim()
$files = @(Get-PromotionFiles -Entry $entry -SourceRoot $root -Commit $head)

$stamp = [guid]::NewGuid().ToString('N').Substring(0, 12)
$tempBase = Join-Path ([System.IO.Path]::GetTempPath()) 'claude'
$work = Join-Path $tempBase ("release-scan-clean-$stamp")
$log = Join-Path $tempBase ("release-scan-clean-$stamp.log")
New-Item -ItemType Directory -Force $work | Out-Null
foreach ($f in $files) {
    $dst = Join-Path $work ($f.Public -replace '/', '\')
    New-Item -ItemType Directory -Force (Split-Path -Parent $dst) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root ($f.Source -replace '/', '\')) -Destination $dst
}

# the scan, once, to a log file (never through a pipe, so its exit code is kept)
& pwsh -NoProfile -File $scan -Root $work -Level Internal > $log 2>&1
$code = $LASTEXITCODE
$text = Get-Content -LiteralPath $log -Raw

$kinds = @{}
foreach ($m in [regex]::Matches($text, '(?m)^.+?:(?:\d+:)? kind=(\S+)')) {
    $k = $m.Groups[1].Value
    $kinds[$k] = 1 + [int]$kinds[$k]
}
$total = 0
foreach ($k in $kinds.Keys) { $total += $kinds[$k] }
$summary = [regex]::Match($text, 'level Internal, (\d+) finding\(s\)')

Write-Host "  counts: files $($files.Count), exit $code, learnings $([int]$kinds['learnings-undeclassified']), host-name $([int]$kinds['host-name']), client-name $([int]$kinds['client-name']), internal-path $([int]$kinds['internal-path']), all $total"

Check ($code -ne 2 -and $summary.Success) 'the scan ran to a verdict over the promoted set (not exit 2)'
Check ([int]$kinds['learnings-undeclassified'] -eq 0) 'row 1: no learnings-undeclassified finding'
Check ([int]$kinds['host-name'] -eq 0) 'row 2: no host-name finding'
Check ([int]$kinds['client-name'] -eq 0) 'row 3: no client-name finding'
Check ([int]$kinds['internal-path'] -eq 0) 'row 4: no internal-path finding'
Check ($summary.Success -and [int]$summary.Groups[1].Value -eq 0 -and $total -eq 0) 'row 6: the closing check reads 0 findings over the promoted set'

# row 7: no internal task or decision id is written into a promoted file. Counts only, never a value.
$taskIdCount = 0; $decisionIdCount = 0; $idFileCount = 0
foreach ($f in $files) {
    $promotedText = [System.IO.File]::ReadAllText((Join-Path $work ($f.Public -replace '/', '\')))
    $taskHits = [regex]::Matches($promotedText, 'T-\d{3,5}').Count
    $decisionHits = [regex]::Matches($promotedText, '\d{4}-\d{2}-\d{2}#[a-z0-9-]+-\d+').Count
    $taskIdCount += $taskHits; $decisionIdCount += $decisionHits
    if (($taskHits + $decisionHits) -gt 0) { $idFileCount++ }
}
Write-Host "  ids: $taskIdCount task, $decisionIdCount decision, $idFileCount files"
Check ($taskIdCount + $decisionIdCount -eq 0) 'row 7: no internal task or decision id in a promoted file'

Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue

Write-Host "release-scan-clean.selftest: $($pass + $fail) assertions, $fail failures"
if ($fail -gt 0) { exit 1 }
exit 0
