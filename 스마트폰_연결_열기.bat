@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ============================================================
echo   별숲 아틀리에 — 스마트폰 + PC 동시 접속 서버 시작 중...
echo   PC에서 열린 화면 좌측 하단 [스마트폰 앱 · QR 연결]을 누르면
echo   와이프분 폰 카메라로 QR코드를 찍어 바로 열 수 있습니다!
echo ============================================================
start "" cmd /c "timeout /t 2 /nobreak > nul && start http://localhost:5173"
call npm.cmd run dev -- --host --port 5173
pause
