@echo off
title ISL Translator - Production Multi-User Server
echo ========================================================
echo   Starting Production WSGI Server (Waitress 32 Threads)
echo   Capacity: 100+ Concurrent Real-Time Users
echo ========================================================

start "Waitress WSGI Server" .\venv\Scripts\python.exe run_production.py
timeout /t 3 /nobreak > nul

echo.
echo Starting Cloudflare Public HTTPS Tunnel...
start "Cloudflare Tunnel" .\cloudflared.exe tunnel --url http://localhost:5000 --no-autoupdate

echo.
echo Server and Tunnel are running!
pause
