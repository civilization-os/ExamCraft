@echo off
node "%~dp0scripts\start-local.mjs"
if errorlevel 1 (
  pause
  exit /b 1
)
