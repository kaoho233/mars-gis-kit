@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  start "" "index.html"
  exit /b
)
echo Open http://127.0.0.1:8842/ in your browser
python -m http.server 8842 --bind 127.0.0.1
pause
