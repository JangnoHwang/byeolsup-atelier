@echo off
cd /d "%~dp0"
echo ============================================================
echo   Starting Byeolsup Atelier (PC Browser)...
echo ============================================================
start "" cmd /c "timeout /t 2 /nobreak > nul && start http://localhost:5173"
call npm.cmd run dev -- --port 5173
pause
