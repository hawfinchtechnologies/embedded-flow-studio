Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ToolsRoot = Join-Path $RepoRoot "src-tauri\target\.tauri"
New-Item -ItemType Directory -Force -Path $ToolsRoot | Out-Null

function Test-FileHash {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Algorithm,
        [Parameter(Mandatory = $true)][string]$Expected
    )
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        return $false
    }
    $actual = (Get-FileHash -LiteralPath $Path -Algorithm $Algorithm).Hash.ToUpperInvariant()
    return $actual -eq $Expected.ToUpperInvariant()
}

function Invoke-VerifiedDownload {
    param(
        [Parameter(Mandatory = $true)][string]$Url,
        [Parameter(Mandatory = $true)][string]$DestPath,
        [Parameter(Mandatory = $true)][string]$Algorithm,
        [Parameter(Mandatory = $true)][string]$ExpectedHash,
        [int]$MaxAttempts = 3
    )
    $tmpPath = "$DestPath.part"
    $curlCmd = Get-Command curl.exe -ErrorAction SilentlyContinue
    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try {
            if (Test-Path -LiteralPath $tmpPath) {
                Remove-Item -LiteralPath $tmpPath -Force
            }
            Write-Host "Downloading $Url (attempt $attempt/$MaxAttempts)..."
            if ($curlCmd) {
                & $curlCmd.Source --retry 5 --retry-delay 5 --connect-timeout 30 --max-time 600 -fSL -o $tmpPath $Url
                if ($LASTEXITCODE -ne 0) {
                    throw "curl.exe exited with code $LASTEXITCODE"
                }
            } else {
                Invoke-WebRequest -Uri $Url -OutFile $tmpPath -TimeoutSec 600 -UseBasicParsing
            }
            if (-not (Test-FileHash -Path $tmpPath -Algorithm $Algorithm -Expected $ExpectedHash)) {
                $actual = (Get-FileHash -LiteralPath $tmpPath -Algorithm $Algorithm).Hash
                throw "$Algorithm mismatch for ${Url}: expected $ExpectedHash, got $actual"
            }
            if (Test-Path -LiteralPath $DestPath) {
                Remove-Item -LiteralPath $DestPath -Force
            }
            Move-Item -LiteralPath $tmpPath -Destination $DestPath -Force
            return
        } catch {
            if (Test-Path -LiteralPath $tmpPath) {
                Remove-Item -LiteralPath $tmpPath -Force -ErrorAction SilentlyContinue
            }
            if ($attempt -ge $MaxAttempts) {
                throw
            }
            Write-Warning "Download attempt $attempt failed: $($_.Exception.Message). Retrying..."
            Start-Sleep -Seconds ($attempt * 5)
        }
    }
}

function Test-AllFilesExist {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [Parameter(Mandatory = $true)][string[]]$RelativeFiles
    )
    if (-not (Test-Path -LiteralPath $Directory -PathType Container)) {
        return $false
    }
    foreach ($rel in $RelativeFiles) {
        if (-not (Test-Path -LiteralPath (Join-Path $Directory $rel) -PathType Leaf)) {
            return $false
        }
    }
    return $true
}

# 1. WiX Toolset 3.14.1
$WixDir = Join-Path $ToolsRoot "WixTools-3.14.1"
$WixRequired = @(
    "candle.exe", "candle.exe.config", "darice.cub", "light.exe", "light.exe.config",
    "wconsole.dll", "winterop.dll", "wix.dll", "WixUIExtension.dll", "WixUtilExtension.dll"
)
if (Test-AllFilesExist -Directory $WixDir -RelativeFiles $WixRequired) {
    Write-Host "Using cached WiX tools at $WixDir"
} else {
    $copiedFromLocal = $false
    if ($env:LOCALAPPDATA) {
        foreach ($cand in @(
            (Join-Path $env:LOCALAPPDATA "tauri\WixTools-3.14.1"),
            (Join-Path $env:LOCALAPPDATA "tauri\WixTools314")
        )) {
            if (Test-AllFilesExist -Directory $cand -RelativeFiles $WixRequired) {
                Write-Host "Copying WiX tools from runner cache $cand -> $WixDir"
                if (Test-Path -LiteralPath $WixDir) { Remove-Item -LiteralPath $WixDir -Recurse -Force }
                Copy-Item -LiteralPath $cand -Destination $WixDir -Recurse -Force
                $copiedFromLocal = $true
                break
            }
        }
    }
    if (-not $copiedFromLocal) {
        $wixZip = Join-Path $ToolsRoot "wix314-binaries.zip"
        Invoke-VerifiedDownload `
            -Url "https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip" `
            -DestPath $wixZip `
            -Algorithm "SHA256" `
            -ExpectedHash "6ac824e1642d6f7277d0ed7ea09411a508f6116ba6fae0aa5f2c7daa2ff43d31"
        if (Test-Path -LiteralPath $WixDir) { Remove-Item -LiteralPath $WixDir -Recurse -Force }
        New-Item -ItemType Directory -Force -Path $WixDir | Out-Null
        Expand-Archive -LiteralPath $wixZip -DestinationPath $WixDir -Force
        Remove-Item -LiteralPath $wixZip -Force
        if (-not (Test-AllFilesExist -Directory $WixDir -RelativeFiles $WixRequired)) {
            throw "Extracted WiX archive is missing required binaries in $WixDir"
        }
    }
}

Write-Host "Windows WiX Tauri bundler tools verified in $ToolsRoot"
