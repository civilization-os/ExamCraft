# Windows local development (same launcher as start-local.cmd).
$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'scripts/start-local.mjs')
if ($LASTEXITCODE -ne 0) { throw "ExamCraft startup failed (exit $LASTEXITCODE)." }
