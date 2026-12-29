@echo off
cd /d "%~dp0"
if not exist node_modules\vite\bin\vite.js call npm ci
if not exist dist\index.html call npm run build
call npm run dev -- --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 start "" http://127.0.0.1:5173/
