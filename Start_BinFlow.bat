@echo off
setlocal
set PYTHONUTF8=1
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  where py >nul 2>nul
  if errorlevel 1 (
    python -m venv .venv
  ) else (
    py -3.12 -m venv .venv 2>nul || py -3.11 -m venv .venv 2>nul || py -3 -m venv .venv
  )
)
if not exist .venv\Scripts\python.exe goto failed
.venv\Scripts\python.exe -c "import flask,osmnx,networkx,waitress,psycopg; from ortools.constraint_solver import pywrapcp" 2>nul
if errorlevel 1 (
  .venv\Scripts\python.exe -m pip install -r requirements.txt
  if errorlevel 1 goto failed
)
.venv\Scripts\python.exe app.py --open %*
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check 64-bit Python 3.11 or 3.12, internet access and the error above.
echo Open Start_Here.html for troubleshooting and setup.
pause
