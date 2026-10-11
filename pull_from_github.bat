@echo off
title Get Latest Changes from GitHub
echo ========================================================
echo   Downloading latest changes from GitHub...
echo ========================================================
echo.
cd /d "%~dp0"
git pull
echo.
if %errorlevel% equ 0 (
    echo ========================================================
    echo   SUCCESS! All latest changes downloaded!
    echo ========================================================
) else (
    echo Failed to pull changes. Check connection.
)
echo.
pause
