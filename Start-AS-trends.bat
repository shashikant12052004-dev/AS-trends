@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto install
where py >nul 2>&1
if errorlevel 1 (
    python -m venv .venv
) else (
    py -3 -m venv .venv
)
if not exist ".venv\Scripts\python.exe" goto failed
:install
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
echo Keep this window open. Press Ctrl+C to stop the store.
".venv\Scripts\python.exe" app.py --open
if errorlevel 1 goto failed
exit /b
:failed
echo Setup or launch failed. Check Python 3.12, internet access and port 5000.
pause
exit /b 1
