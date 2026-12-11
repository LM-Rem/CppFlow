$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting CppFlow Backend (FastAPI + g++/gdb) on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
$backendJob = Start-Process -FilePath "python" -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" -WorkingDirectory "$root\backend" -PassThru

Write-Host "Starting CppFlow Frontend (Vite) on http://localhost:5173 ..." -ForegroundColor Green
try {
    Set-Location "$root\frontend"
    npm run dev
} finally {
    if ($backendJob -and !$backendJob.HasExited) {
        Stop-Process -Id $backendJob.Id -Force
    }
}
