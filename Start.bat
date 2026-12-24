@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 (
  echo Install Node.js 24 or later from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
set PORT=3000
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:3000'"
node scripts/dev.mjs
if errorlevel 1 pause
