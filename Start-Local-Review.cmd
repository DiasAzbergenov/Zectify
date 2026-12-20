@echo off
setlocal
set "OVERPAY_API_KEY="
set "DEEPSEEK_API_KEY="
cd /d "%~dp0" || exit /b 1
set "ZECTIFY_LIVE=0"
set "SPECGUARD_LIVE=0"
set "ZECTIFY_LOCAL_REVIEW=0"
set "SPECGUARD_LOCAL_REVIEW=0"
set "SPECGUARD_FRONTEND_DIR=%CD%\frontend\dist"
set "PYTHONDONTWRITEBYTECODE=1"
if exist ".venv\Scripts\python.exe" set "SPECGUARD_PYTHON=%CD%\.venv\Scripts\python.exe"
if not defined SPECGUARD_PYTHON if exist ".specguard\python-path.txt" set /p "SPECGUARD_PYTHON=" < ".specguard\python-path.txt"
if not defined SPECGUARD_PYTHON set "SPECGUARD_PYTHON=python"
if not exist "frontend\dist\index.html" (
  echo Build the frontend first with npm --prefix frontend run build.
  pause
  exit /b 1
)
echo Zectify - Offline review
echo Open http://127.0.0.1:8177/ in your browser. Press Ctrl+C to stop.
"%SPECGUARD_PYTHON%" -m uvicorn specguard.cloud:app --host 127.0.0.1 --port 8177 --no-proxy-headers --no-access-log
if errorlevel 1 pause
