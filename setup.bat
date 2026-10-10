@echo off
echo ===================================================
echo ISL Translator Setup Script
echo ===================================================
echo.

:: Check for Administrator privileges
net session >nul 2>&1
if %errorLevel% == 0 (
    echo [OK] Running with Administrator privileges.
) else (
    echo [ERROR] This script needs Administrator privileges to enable Long Paths.
    echo Please right-click setup.bat and select "Run as administrator".
    pause
    exit /b
)

echo Enabling Windows Long Paths...
reg add "HKLM\SYSTEM\CurrentControlSet\Control\FileSystem" /v LongPathsEnabled /t REG_DWORD /d 1 /f
echo.

echo Installing Python dependencies (this may take a few minutes)...
pip install tensorflow pandas numpy scikit-learn opencv-python pyttsx3 flask flask-cors
echo.

echo ===================================================
echo Setup Complete!
echo You can now run the following commands:
echo 1. Train the model: python train_model.py
echo 2. Run the website: python app.py
echo ===================================================
pause
