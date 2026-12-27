param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$fontsDir = Join-Path $PSScriptRoot '..\frontend\fonts'
New-Item -ItemType Directory -Force -Path $fontsDir | Out-Null

# 1. Source Han Serif SC Light (SIL OFL 1.1)
$shsPath = Join-Path $fontsDir 'SourceHanSerifSC-Light.otf'
if ($Force -or !(Test-Path $shsPath) -or (Get-Item $shsPath).Length -lt 20000000) {
    $shsUrl = 'https://github.com/adobe-fonts/source-han-serif/raw/release/OTF/SimplifiedChinese/SourceHanSerifSC-Light.otf'
    Write-Host "Downloading SourceHanSerifSC-Light.otf ..."
    Invoke-WebRequest -Uri $shsUrl -OutFile $shsPath -UseBasicParsing -TimeoutSec 120
    $magic = [System.Text.Encoding]::ASCII.GetString([System.IO.File]::ReadAllBytes($shsPath)[0..3])
    if ($magic -ne 'OTTO') {
        throw "Unexpected font header for SourceHanSerifSC-Light.otf: $magic"
    }
    Write-Host "Saved SourceHanSerifSC-Light.otf"
} else {
    Write-Host "Skipping SourceHanSerifSC-Light.otf (already present)"
}

# 2. Zhuque Fangsong v0.212 (SIL OFL 1.1)
$zqPath = Join-Path $fontsDir 'ZhuqueFangsong-Regular.ttf'
if ($Force -or !(Test-Path $zqPath) -or (Get-Item $zqPath).Length -lt 5000000) {
    $zipPath = Join-Path $fontsDir 'zhuque-tmp.zip'
    $tmpDir = Join-Path $fontsDir 'zhuque-tmp'
    $zqUrl = 'https://github.com/TrionesType/zhuque/releases/download/v0.212/ZhuqueFangsong-v0.212.zip'
    Write-Host "Downloading ZhuqueFangsong-Regular.ttf ..."
    Invoke-WebRequest -Uri $zqUrl -OutFile $zipPath -UseBasicParsing -TimeoutSec 120
    if (Test-Path $tmpDir) { Remove-Item $tmpDir -Recurse -Force }
    Expand-Archive -Path $zipPath -DestinationPath $tmpDir -Force
    $ttf = Get-ChildItem -Path $tmpDir -Recurse -Filter '*.ttf' | Select-Object -First 1
    if (!$ttf) {
        throw "No .ttf file found in ZhuqueFangsong release archive"
    }
    Copy-Item $ttf.FullName $zqPath -Force
    Remove-Item $zipPath, $tmpDir -Recurse -Force
    Write-Host "Saved ZhuqueFangsong-Regular.ttf"
} else {
    Write-Host "Skipping ZhuqueFangsong-Regular.ttf (already present)"
}

Write-Host "All fonts ready in $fontsDir"
