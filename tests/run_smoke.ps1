# Smoke test JellyH Windows : lance l'exe en mode pilote et relit le journal.
param(
    [Parameter(Mandatory = $true)][string]$Fixture,
    [string]$Exe = (Join-Path $PSScriptRoot '..\out\JellyH-windows-x64.exe')
)
$ErrorActionPreference = 'Stop'
$log = Join-Path $env:TEMP 'jellyh-smoke.log'
if (Test-Path $log) { Remove-Item $log -Force }
$env:JELLYH_SMOKE_LOG = $log
& $Exe --smoke $Fixture
$code = $LASTEXITCODE
if (Test-Path $log) { Get-Content $log }
exit $code
