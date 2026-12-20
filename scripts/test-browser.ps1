# Run in a fresh PowerShell process from the checkout, e.g. pwsh -File scripts/test-browser.ps1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$env:ZECTIFY_LIVE = '0'
$env:SPECGUARD_LIVE = '0'
$env:ZECTIFY_LOCAL_REVIEW = '0'
$env:SPECGUARD_LOCAL_REVIEW = '0'
$env:OVERPAY_API_KEY = $null
$env:DEEPSEEK_API_KEY = $null
$env:SPECGUARD_API = 'http://127.0.0.1:8000'
$env:SPECGUARD_TEST_URL = $null
$env:SPECGUARD_PRESTARTED = '1'
if (!$env:SPECGUARD_BROWSER) { $env:SPECGUARD_BROWSER = 'chrome' }
if (!$env:SPECGUARD_PYTHON) {
    $env:SPECGUARD_PYTHON = (Resolve-Path -LiteralPath '.venv\Scripts\python.exe').Path
}
$backend = Start-Process -FilePath $env:SPECGUARD_PYTHON -ArgumentList '-m','uvicorn','specguard.api:app','--host','127.0.0.1','--port','8000','--no-access-log','--no-proxy-headers' -PassThru -WindowStyle Hidden
try {
    $front = Start-Process -FilePath node -WorkingDirectory (Resolve-Path frontend).Path -ArgumentList 'node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort' -PassThru -WindowStyle Hidden
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        if ($front.HasExited -or $backend.HasExited) { throw 'Test servers unavailable. Check ports 5173 and 8000.' }
        try {
            $health = Invoke-RestMethod -Uri 'http://127.0.0.1:5173/api/health' -TimeoutSec 2
            if ($health.status -eq 'ok') { $ready = $true; break }
        } catch { continue }
    }
    if (!$ready) { throw 'Local browser test servers did not become ready.' }
    npm.cmd --prefix frontend run e2e -- --reporter=dot
    $code = $LASTEXITCODE
} finally {
    if ($front -and !$front.HasExited) { Stop-Process -Id $front.Id }
    if (!$backend.HasExited) { Stop-Process -Id $backend.Id }
}
exit $code
