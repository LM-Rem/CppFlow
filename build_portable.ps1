<#
.SYNOPSIS
  Build a 100% self-contained, offline Windows Portable ("green software") package for CppFlow.
  Output: .\dist_portable\CppFlow-Portable\CppFlow.exe

.EXAMPLE
  .\build_portable.ps1
  .\build_portable.ps1 -UpdateZip
  .\build_portable.ps1 -Zip -UpdateZip
  .\build_portable.ps1 -MingwDir "D:\Code\mingw64" -Zip -UpdateZip
#>
param(
    [string]$MingwDir = "",
    [string]$Version = "",
    [switch]$SkipFrontendBuild,
    [switch]$Zip,
    [switch]$UpdateZip
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$DistBase = Join-Path $Root "dist_portable"
$OutDir = Join-Path $DistBase "CppFlow-Portable"
$BuildTmp = Join-Path $Root "build\pyinstaller"

# Auto-read APP_VERSION from backend\version.py when -Version is omitted
if (-not $Version) {
    $VerFile = Join-Path $Root "backend\version.py"
    if (Test-Path $VerFile) {
        $verContent = Get-Content -Path $VerFile -Raw -Encoding UTF8
        if ($verContent -match 'APP_VERSION\s*=\s*"([^"]+)"') {
            $Version = $Matches[1]
        }
    }
}
if (-not $Version) { $Version = "2.0.0" }
Write-Host "Target Version: v$Version" -ForegroundColor Cyan

Write-Host "`n=== [1/5] Locating MinGW64 Toolchain ===" -ForegroundColor Cyan
if (-not $MingwDir) {
    $gppCmd = Get-Command g++ -ErrorAction SilentlyContinue
    if ($gppCmd) {
        $MingwDir = Split-Path -Parent (Split-Path -Parent $gppCmd.Source)
    }
}
if (-not $MingwDir -or -not (Test-Path (Join-Path $MingwDir "bin\g++.exe")) -or -not (Test-Path (Join-Path $MingwDir "bin\gdb.exe"))) {
    throw "Could not find a valid MinGW64 directory containing bin\g++.exe and bin\gdb.exe. Pass -MingwDir <path>."
}
Write-Host "Using MinGW64: $MingwDir" -ForegroundColor Green

Write-Host "`n=== [2/5] Building Offline Frontend (with bundled Monaco) ===" -ForegroundColor Cyan
if (-not $SkipFrontendBuild) {
    Push-Location (Join-Path $Root "frontend")
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend build failed!" }
    } finally {
        Pop-Location
    }
}

Write-Host "`n=== [3/5] Packaging CppFlow.exe via PyInstaller ===" -ForegroundColor Cyan
python -m PyInstaller --version | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller is not installed. Run: python -m pip install pyinstaller"
}

$IconPath = Join-Path $Root "assets\cppflow.ico"
if (-not (Test-Path $IconPath)) {
    Write-Host "Generating assets\cppflow.ico ..." -ForegroundColor Yellow
    python (Join-Path $Root "assets\generate_icon.py")
    if ($LASTEXITCODE -ne 0) { throw "Failed to generate icon!" }
}

if (Test-Path $OutDir) { Remove-Item -Recurse -Force $OutDir }
if (Test-Path $BuildTmp) { Remove-Item -Recurse -Force $BuildTmp }
New-Item -ItemType Directory -Force -Path $DistBase | Out-Null

python -m PyInstaller `
    --noconfirm `
    --onedir `
    --console `
    --name "CppFlow" `
    --icon $IconPath `
    --distpath $DistBase `
    --workpath $BuildTmp `
    --specpath $BuildTmp `
    --paths (Join-Path $Root "backend") `
    --hidden-import "uvicorn.logging" `
    --hidden-import "uvicorn.loops" `
    --hidden-import "uvicorn.loops.auto" `
    --hidden-import "uvicorn.protocols" `
    --hidden-import "uvicorn.protocols.http" `
    --hidden-import "uvicorn.protocols.http.auto" `
    --hidden-import "uvicorn.protocols.http.h11_impl" `
    --hidden-import "uvicorn.protocols.websockets" `
    --hidden-import "uvicorn.protocols.websockets.auto" `
    --hidden-import "uvicorn.lifespan" `
    --hidden-import "uvicorn.lifespan.on" `
    --hidden-import "uvicorn.lifespan.off" `
    --hidden-import "multipart" `
    --exclude-module "numpy" `
    --exclude-module "PIL" `
    --exclude-module "pygame" `
    --exclude-module "tkinter" `
    --exclude-module "matplotlib" `
    --exclude-module "scipy" `
    --exclude-module "pytest" `
    (Join-Path $Root "backend\portable_launcher.py")

if ($LASTEXITCODE -ne 0) { throw "PyInstaller packaging failed!" }

Rename-Item -Path (Join-Path $DistBase "CppFlow") -NewName "CppFlow-Portable"

Write-Host "`n=== [4/5] Copying Offline Web Assets, GDB Tracer & Trimmed MinGW64 ===" -ForegroundColor Cyan
Copy-Item -Recurse -Force (Join-Path $Root "frontend\dist") (Join-Path $OutDir "web")
New-Item -ItemType Directory -Force -Path (Join-Path $OutDir "backend") | Out-Null
Copy-Item -Force (Join-Path $Root "backend\gdb_tracer.py") (Join-Path $OutDir "backend\gdb_tracer.py")

# Copy MinGW64 while trimming large unused components (Fortran, LTO, docs, locales, opt headers)
$TargetMingw = Join-Path $OutDir "toolchain\mingw64"
New-Item -ItemType Directory -Force -Path $TargetMingw | Out-Null

$rcArgs = @(
    $MingwDir, $TargetMingw,
    "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NC", "/NS", "/MT:8",
    "/XD", (Join-Path $MingwDir "share\man"),
           (Join-Path $MingwDir "share\info"),
           (Join-Path $MingwDir "share\locale"),
           (Join-Path $MingwDir "share\doc"),
           (Join-Path $MingwDir "opt\include"),
           (Join-Path $MingwDir "opt\info"),
           (Join-Path $MingwDir "licenses"),
    "/XF", "f951.exe", "*gfortran*.exe", "libgfortran*", "lto1.exe", "lto-dump.exe",
           "*.pdb", "c++.exe", "x86_64-w64-mingw32-c++.exe", "x86_64-w64-mingw32-g++.exe",
           "x86_64-w64-mingw32-gcc-*.exe"
)
& robocopy @rcArgs | Out-Null
if ($LASTEXITCODE -gt 7) {
    throw "Robocopy failed with exit code $LASTEXITCODE"
}
$global:LASTEXITCODE = 0

# Write concise portable README for end users
$UserReadme = @"
CppFlow Studio — 绿色便携版（免安装 / 100% 离线运行）
==================================================

使用方式：
1. 直接双击本目录下的 CppFlow.exe；
2. 程序将自动选择空闲端口并打开默认浏览器进入 CppFlow 界面；
3. 无需安装 Python、Node.js、MinGW 或配置任何环境变量，支持离线使用；
4. 使用完毕后直接关闭 CppFlow.exe 黑色状态窗口即可彻底退出（无后台残留）；
5. 卸载方式：直接删除整个 CppFlow-Portable 文件夹即可。

命令行可选参数：
  CppFlow.exe --port 8080       指定监听端口
  CppFlow.exe --no-browser      仅启动服务，不自动弹出浏览器
"@
Set-Content -Path (Join-Path $OutDir "使用说明.txt") -Value $UserReadme -Encoding UTF8

$totalMB = [math]::Round(((Get-ChildItem $OutDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "`n=== [5/5] Portable Package Ready! ===" -ForegroundColor Green
Write-Host "Version       : v$Version" -ForegroundColor Green
Write-Host "Output folder : $OutDir" -ForegroundColor Green
Write-Host "Total size    : $totalMB MB (uncompressed)" -ForegroundColor Green

if ($UpdateZip) {
    $UpdateStage = Join-Path $BuildTmp "update_stage"
    if (Test-Path $UpdateStage) { Remove-Item -Recurse -Force $UpdateStage }
    New-Item -ItemType Directory -Force -Path $UpdateStage | Out-Null

    foreach ($item in @("CppFlow.exe", "_internal", "web", "backend", "使用说明.txt")) {
        $src = Join-Path $OutDir $item
        if (Test-Path $src) {
            Copy-Item -Recurse -Force $src (Join-Path $UpdateStage $item)
        }
    }

    $UpdateZipName = "CppFlow-Update-v$Version-win64.zip"
    $UpdateZipPath = Join-Path $DistBase $UpdateZipName
    if (Test-Path $UpdateZipPath) { Remove-Item -Force $UpdateZipPath }
    Write-Host "Compressing lightweight update archive to $UpdateZipPath ..." -ForegroundColor Cyan
    Compress-Archive -Path (Join-Path $UpdateStage "*") -DestinationPath $UpdateZipPath -CompressionLevel Optimal

    $updateMB = [math]::Round(((Get-Item $UpdateZipPath).Length / 1MB), 1)
    $updateHash = (Get-FileHash -Algorithm SHA256 -Path $UpdateZipPath).Hash.ToLower()
    $UpdateShaPath = "$UpdateZipPath.sha256"
    Set-Content -Path $UpdateShaPath -Value "$updateHash  $UpdateZipName" -Encoding ASCII

    Write-Host "Update zip    : $UpdateZipPath ($updateMB MB)" -ForegroundColor Green
    Write-Host "Update SHA256 : $updateHash" -ForegroundColor Green
    Write-Host "Upload both files above to Gitee & GitHub Release tag 'v$Version'!" -ForegroundColor Yellow
}

if ($Zip) {
    $ZipName = "CppFlow-Portable-v$Version-win64.zip"
    $ZipPath = Join-Path $DistBase $ZipName
    if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
    Write-Host "Compressing full portable archive to $ZipPath ..." -ForegroundColor Cyan
    Compress-Archive -Path $OutDir -DestinationPath $ZipPath -CompressionLevel Optimal
    $zipMB = [math]::Round(((Get-Item $ZipPath).Length / 1MB), 1)
    $zipHash = (Get-FileHash -Algorithm SHA256 -Path $ZipPath).Hash.ToLower()
    Set-Content -Path "$ZipPath.sha256" -Value "$zipHash  $ZipName" -Encoding ASCII
    Write-Host "Full zip      : $ZipPath ($zipMB MB)" -ForegroundColor Green
    Write-Host "Full SHA256   : $zipHash" -ForegroundColor Green
}
