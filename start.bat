@echo off
echo Starting WeedScan...
echo.

:: Start FastAPI backend
start "WeedScan Backend" cmd /k "cd /d "%~dp0backend" && python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload"

:: Wait 2 seconds then start frontend
timeout /t 2 /nobreak >nul

:: Start React frontend
start "WeedScan Frontend" cmd /k "cd /d "%~dp0weedscan-web" && npm run dev"

echo.
echo Both servers starting...
echo Backend:  http://localhost:8000
echo Frontend: http://localhost:5173
echo.
echo To open on your phone, use your PC's IP address:
echo   http://YOUR_PC_IP:5173
echo.
pause
