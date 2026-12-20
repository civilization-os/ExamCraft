# ExamCraft + OpenMAIC + WSL PostgreSQL 一键本地启动脚本（Windows PowerShell）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "[1/3] 确认 WSL PostgreSQL 16 已启动..." -ForegroundColor Cyan
Start-Process -FilePath "wsl" -ArgumentList @("-d","Ubuntu","-u","root","--","bash","-c","service postgresql start && exec sleep infinity") -WindowStyle Hidden
Start-Sleep -Seconds 2

Write-Host "[2/3] 启动 OpenMAIC (http://127.0.0.1:3001)..." -ForegroundColor Cyan
Start-Process -FilePath "pwsh" -ArgumentList @("-NoExit","-Command","pnpm --dir `"$root\services\openmaic`" run dev -- -p 3001 -H 127.0.0.1")

Write-Host "[3/3] 启动 ExamCraft (http://127.0.0.1:3000)..." -ForegroundColor Cyan
Start-Process -FilePath "pwsh" -ArgumentList @("-NoExit","-Command","Set-Location `"$root`"; npm run dev")

Write-Host "`n已发起全部服务启动！稍等几秒访问 http://127.0.0.1:3000/" -ForegroundColor Green
