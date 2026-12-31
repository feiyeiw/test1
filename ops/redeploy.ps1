# 13asrs.com — build and deploy to Cloudflare Pages from Windows PowerShell.
#
# Usage (PowerShell):
#   $env:CLOUDFLARE_API_TOKEN = "<your-pages-token>"
#   powershell -ExecutionPolicy Bypass -File ops/redeploy.ps1
# Or in PowerShell 7:  .\ops\redeploy.ps1
#
# Never write the token into a tracked file. See ops/README.md section 4.

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Stage = Join-Path $Root ".deploy-staging"

if (-not $env:CLOUDFLARE_API_TOKEN -and $env:CF_TOKEN_FILE -and (Test-Path -LiteralPath $env:CF_TOKEN_FILE)) {
    $env:CLOUDFLARE_API_TOKEN = (Get-Content -LiteralPath $env:CF_TOKEN_FILE -Raw).Trim()
}
if (-not $env:CLOUDFLARE_API_TOKEN) {
    Write-Error "Set `$env:CLOUDFLARE_API_TOKEN (or CF_TOKEN_FILE) first. See ops/README.md section 4."
    exit 1
}
if (-not $env:CLOUDFLARE_ACCOUNT_ID) {
    $env:CLOUDFLARE_ACCOUNT_ID = "2a06bd562a95d067d87266af1b076167"
}
$env:CI = "true"
$WranglerVersion = if ($env:WRANGLER_VERSION) { $env:WRANGLER_VERSION } else { "4" }

try {
    Write-Host "==> 1/5 Build site (auto-generates sitemap.xml, rss.xml and llms.txt)"
    Push-Location $Root
    try {
        if (-not (Test-Path -LiteralPath (Join-Path $Root "node_modules"))) {
            & npm install
            if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
        }
        & npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
    } finally { Pop-Location }

    Write-Host "==> 2/5 Stage Functions in an isolated directory"
    New-Item -ItemType Directory -Force -Path $Stage | Out-Null
    $StageFunctions = Join-Path $Stage "functions"
    if (Test-Path -LiteralPath $StageFunctions) { Remove-Item -LiteralPath $StageFunctions -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $Root "functions") -Destination $StageFunctions -Recurse

    Write-Host "==> 3/5 Deploy to Cloudflare Pages (project: 13asrs, branch: main)"
    Push-Location $Stage
    try {
        & npx --yes "wrangler@$WranglerVersion" pages deploy (Join-Path $Root "dist") `
            --project-name 13asrs --branch main --commit-dirty=true --cwd $Stage
        if ($LASTEXITCODE -ne 0) { throw "wrangler deploy failed" }
    } finally { Pop-Location }

    Write-Host "==> 4/5 Smoke test"
    foreach ($p in @("/", "/api/health", "/blog", "/case-studies", "/robots.txt", "/sitemap.xml", "/llms.txt")) {
        try {
            $r = Invoke-WebRequest -Uri ("https://13asrs.com" + $p) -UseBasicParsing -TimeoutSec 30
            Write-Host ("{0}  {1}" -f $r.StatusCode, $p)
        } catch {
            Write-Host ("ERR  {0}" -f $p)
        }
    }

    Write-Host "==> 5/5 Search & IndexNow notification (non-blocking)"
    try {
        & node (Join-Path $Root "ops/notify-search.mjs")
        if ($LASTEXITCODE -ne 0) {
            Write-Host "WARNING: notification failed, but deployment is live. Re-run: node ops/notify-search.mjs"
        }
    } catch {
        Write-Host ("WARNING: notification skipped: " + $_.Exception.Message)
    }

    Write-Host "Done. https://13asrs.com"
} finally {
    if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force -ErrorAction SilentlyContinue }
}
