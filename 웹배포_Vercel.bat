@echo off
cd /d "%~dp0"
echo ============================================================
echo   Byeolsup Atelier - Vercel Production Deploy
echo ============================================================
call npx.cmd vercel --prod
pause
