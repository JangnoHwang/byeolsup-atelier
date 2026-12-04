@echo off
cd /d "%~dp0"
echo ============================================================
echo   Byeolsup Atelier - GitHub Upload and Android APK Build
echo ============================================================
echo.
echo   When the GitHub login popup appears:
echo   Click [Sign in with your browser] and then [Authorize].
echo.
git remote set-url origin https://github.com/JangnoHwang/byeolsup-atelier.git
git push -u origin main
if %errorlevel%==0 (
    echo.
    echo ============================================================
    echo   Upload SUCCESS! Opening GitHub Actions page...
    echo   In 3-4 minutes, download [byeolsup-atelier-debug-apk]
    echo   from the Artifacts section at the bottom of the run.
    echo ============================================================
    start https://github.com/JangnoHwang/byeolsup-atelier/actions
) else (
    echo.
    echo   Upload failed. Please check the error message above.
)
pause
