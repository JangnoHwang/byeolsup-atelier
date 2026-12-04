@echo off
cd /d "%~dp0"
echo ============================================================
echo   Starting Byeolsup Atelier (PC + Smartphone Wi-Fi QR)...
echo   Click [Smartphone App / QR] at bottom-left in the browser!
echo ============================================================
start "" cmd /c "timeout /t 2 /nobreak > nul && start http://localhost:5173"
call npm.cmd run dev -- --host --port 5173
pause
