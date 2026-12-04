@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ======================================================
echo   별숲 아틀리에 (동화 작가 작업실)를 시작하고 있어요...
echo ======================================================
start "" cmd /c "timeout /t 2 /nobreak > nul && start http://localhost:5173"
call npm.cmd run dev -- --port 5173
pause
