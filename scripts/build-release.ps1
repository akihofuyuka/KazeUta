$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $env:USERPROFILE ".cargo" }
$rustupHome = if ($env:RUSTUP_HOME) { $env:RUSTUP_HOME } else { Join-Path $env:USERPROFILE ".rustup" }

$flags = @(
    "--remap-path-prefix=$cargoHome=/cargo",
    "--remap-path-prefix=$rustupHome=/rustup",
    "--remap-path-prefix=$($env:USERPROFILE)=/home",
    "--remap-path-prefix=$repoRoot=/src",
    "-C link-arg=/PDBALTPATH:%_PDB%"
)
$env:RUSTFLAGS = $flags -join " "

Write-Host "Building KazeUta release with sanitized path prefixes..."
Push-Location (Join-Path $repoRoot "src-tauri")
try {
    cargo build --release
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
} finally {
    Pop-Location
}

Write-Host "Done: $(Join-Path $repoRoot 'src-tauri\target\release\KazeUta.exe')"
