@echo off
title RuralRide Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Install LTS from https://nodejs.org
  pause & exit /b 1
)
for /f "tokens=1 delims=." %%a in ('node -v') do set NV=%%a
set NV=%NV:v=%
if %NV% LSS 22 (
  echo [ERROR] Node.js 22 or newer is required. Please update Node.js.
  pause & exit /b 1
)
if not exist .env copy .env.example .env >nul
if not exist data\ruralride.db (
  echo First run: seeding demo riders and trips...
  node --disable-warning=ExperimentalWarning src\seed.js
)

echo ======================================================================
echo                  RuralRide Platform is Running!
echo ======================================================================
echo   Passenger app : http://localhost:3000
echo   Driver app    : http://localhost:3000/driver
echo   Admin panel   : http://localhost:3000/admin
echo.
echo   Pre-seeded Demo Riders (Mobile OTP):
echo     - 9000000001 (Ramesh Yadav  - Alwar to Behror)
echo     - 9000000002 (Sunil Meena   - Alwar to Tijara)
echo     - 9000000003 (Mahesh Gurjar - Rajgarh to Alwar)
echo.
echo   Admin Panel Login:
echo     - Mobile   : 9887087343
echo     - Password : LokeshYadav@631
echo.
echo   Development Mode: OTP codes appear directly on screen / console.
echo   Press Ctrl+C to stop the server at any time.
echo ======================================================================
echo.

start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node --disable-warning=ExperimentalWarning src\server.js
pause
