@echo off
title Push ISL Translator to GitHub
echo ========================================================
echo   Pushing code to https://github.com/vicky232444-tech/isl-translator.git
echo ========================================================
echo.
cd /d C:\nexoraproject
echo Running: git push -u origin main
echo (If a browser window pops up, click 'Sign in with your browser')
echo.
git push -u origin main
echo.
if %errorlevel% equ 0 (
    echo ========================================================
    echo   SUCCESS! Project is uploaded to GitHub!
    echo ========================================================
) else (
    echo.
    echo Something went wrong. Check your GitHub credentials.
)
echo.
pause
