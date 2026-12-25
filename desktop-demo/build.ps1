# Builds the engine and the desktop from a Veyra Labs checkout and copies both into public/.
# Needs the .NET 11 SDK, Node.js, a Veyra checkout beside the app's, and `npm ci` done in the app's web folder.
param([Parameter(Mandatory)][string]$App)
$ErrorActionPreference = 'Stop'
$site = Resolve-Path "$PSScriptRoot/.."

# The engine: the app's browser demo, with the desktop's answers added. No symbols, so no local paths are shipped.
$env:CustomAfterMicrosoftCommonTargets = "$PSScriptRoot/Desk.targets"
$env:TrimmerRemoveSymbols = 'true'; $env:DebugType = 'none'
& "$App/demo/build.ps1" -Site $site

$work = "$App/web/site-demo"
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory $work | Out-Null
Copy-Item "$PSScriptRoot/*" $work -Include *.ts, *.tsx, *.html
Push-Location "$App/web"
try { npx vite build --config site-demo/vite.config.ts; if ($LASTEXITCODE) { throw 'The desktop did not build.' } }
finally { Pop-Location }
if (Test-Path "$site/public/desktop") { Remove-Item -Recurse -Force "$site/public/desktop" }
Copy-Item -Recurse "$work/out" "$site/public/desktop"
Remove-Item -Recurse -Force $work
