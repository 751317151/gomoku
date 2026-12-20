[CmdletBinding()]
param([switch]$SkipDocker, [switch]$InProcessTests)

$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
Push-Location $taskRoot
try {
    & npm ci --no-audit --no-fund --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw "Frontend dependency install failed with exit code $LASTEXITCODE" }
    & npm run build:frontend
    if ($LASTEXITCODE -ne 0) { throw "TypeScript frontend build failed with exit code $LASTEXITCODE" }

    $taskPom = 'gomoku-game/gomoku-game/pom.xml'
    # On busy Windows hosts the old Surefire fork watchdog can terminate before
    # any test runs. This opt-in keeps the full suite in Maven's JVM instead.
    if ($InProcessTests) {
        & mvn -q -f $taskPom '-DforkCount=0' test
    } else {
        & mvn -q -f $taskPom test
    }
    if ($LASTEXITCODE -ne 0) { throw "Maven tests failed with exit code $LASTEXITCODE" }

    $taskJsFiles = @(Get-ChildItem 'gomoku-game/gomoku-game/src/main/resources/static' -Filter '*.js' -File -Recurse |
        ForEach-Object { $_.FullName }) +
        @(Get-ChildItem 'gomoku-game/gomoku-game/docs/smoke' -Filter '*.mjs' -File -Recurse | ForEach-Object { $_.FullName })
    foreach ($taskFile in $taskJsFiles) {
        & node --check $taskFile
        if ($LASTEXITCODE -ne 0) { throw "JavaScript syntax check failed: $taskFile" }
    }

    # This codec regression suite has no server or browser dependency, so keep
    # its wire-format assertions in the default project verification gate.
    $taskCodecSmoke = 'gomoku-game/gomoku-game/docs/smoke/smoke-protocol-codec.mjs'
    & node $taskCodecSmoke
    if ($LASTEXITCODE -ne 0) { throw "Protocol codec smoke test failed: $taskCodecSmoke" }

    $taskLibrarySmoke = 'gomoku-game/gomoku-game/docs/smoke/smoke-game-library.mjs'
    & node $taskLibrarySmoke
    if ($LASTEXITCODE -ne 0) { throw "Game library regression failed: $taskLibrarySmoke" }

    $taskMetadataSmoke = 'gomoku-game/gomoku-game/docs/smoke/smoke-game-metadata.mjs'
    & node $taskMetadataSmoke
    if ($LASTEXITCODE -ne 0) { throw "Game metadata regression failed: $taskMetadataSmoke" }

    $taskSettlementSmoke = 'gomoku-game/gomoku-game/docs/smoke/smoke-settlement-reasons.mjs'
    & node $taskSettlementSmoke
    if ($LASTEXITCODE -ne 0) { throw "Settlement guidance regression failed: $taskSettlementSmoke" }

    $taskMoveSequenceSmoke = 'gomoku-game/gomoku-game/docs/smoke/smoke-game-move-sequence.mjs'
    & node $taskMoveSequenceSmoke
    if ($LASTEXITCODE -ne 0) { throw "Game move count regression failed: $taskMoveSequenceSmoke" }

    foreach ($taskReplaySmoke in @('smoke-record-replay-empty.mjs', 'smoke-flight-chess-replay.mjs', 'smoke-pass-move-count.mjs', 'smoke-room-replay.mjs')) {
        $taskReplayPath = Join-Path 'gomoku-game/gomoku-game/docs/smoke' $taskReplaySmoke
        & node $taskReplayPath
        if ($LASTEXITCODE -ne 0) { throw "Record replay regression failed: $taskReplayPath" }
    }

    # 运维脚本也要进语法门禁，避免备份/恢复脚本在真正需要时才发现写坏。
    $taskPowerShellScripts = @('scripts/verify-production.ps1', 'scripts/verify-https.ps1',
        'deploy/backup.ps1', 'deploy/restore.ps1')
    foreach ($taskScript in $taskPowerShellScripts) {
        $parseErrors = $null
        [System.Management.Automation.Language.Parser]::ParseFile(
            (Resolve-Path -LiteralPath $taskScript).Path, [ref]$null, [ref]$parseErrors) | Out-Null
        if ($parseErrors.Count) { throw "PowerShell syntax check failed: $taskScript" }
    }
    foreach ($taskShellScript in @('deploy/backup.sh', 'deploy/restore.sh')) {
        if (-not (Get-Command sh -ErrorAction SilentlyContinue)) { break }
        & sh -n $taskShellScript
        if ($LASTEXITCODE -ne 0) { throw "Shell syntax check failed: $taskShellScript" }
    }

    $taskIndex = Get-Content 'gomoku-game/gomoku-game/src/main/resources/static/index.html' -Raw
    $taskVersions = @([regex]::Matches($taskIndex, '\?v=([0-9]+)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    if ($taskVersions.Count -ne 1) { throw 'Static cache versions are inconsistent in index.html' }
    $taskWorker = Get-Content 'gomoku-game/gomoku-game/src/main/resources/static/sw.js' -Raw
    $taskWorkerVersions = @([regex]::Matches($taskWorker, '\?v=([0-9]+)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
    if ($taskWorkerVersions.Count -ne 1 -or $taskWorkerVersions[0] -ne $taskVersions[0]) {
        throw 'Service Worker shell and index.html must use the same static cache version'
    }
    $taskShellMatches = [regex]::Matches($taskWorker, "CACHE_NAME\s*=\s*'gomoku-shell-v([0-9]+)'")
    if ($taskShellMatches.Count -ne 1) { throw 'Service Worker must declare exactly one gomoku shell cache version' }
    $taskShellVersion = $taskShellMatches[0].Groups[1].Value
    $taskExpectedShellVersion = [int]$taskVersions[0] - 68
    if ([int]$taskShellVersion -ne $taskExpectedShellVersion) {
        throw "Service Worker shell version $taskShellVersion does not match static release $($taskVersions[0])"
    }
    $taskVersionedAssets = [regex]::Matches($taskIndex, '(?:src|href)="([^"]+?v=[0-9]+)"') |
        ForEach-Object { $_.Groups[1].Value }
    foreach ($taskAsset in $taskVersionedAssets) {
        $taskShellPath = '/' + $taskAsset.TrimStart('/')
        if (-not $taskWorker.Contains("'$taskShellPath'")) {
            throw "Service Worker shell is missing an index.html asset: $taskShellPath"
        }
    }

    if (-not $SkipDocker) {
        docker compose -f docker-compose.yml config --quiet
        docker compose -f docker-compose.yml -f docker-compose.https.yml config --quiet
    }
    Write-Host "Project verification passed: cache version $($taskVersions[0])"
} finally { Pop-Location }
