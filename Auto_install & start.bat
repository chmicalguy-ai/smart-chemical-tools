@echo off
title Chemistry Website Launcher

cd /d %~dp0

echo ==============================
echo  CHEMISTRY WEBSITE STARTER
echo ==============================
echo.

:: =========================
:: CHECK NODE
:: =========================
echo [1/3] Checking Node.js...

node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed
    echo Install: installers\nodejs.msi
    pause
    exit
) else (
    echo Node.js OK
)

:: =========================
:: CHECK MONGODB (PORT METHOD)
:: =========================
echo [2/3] Checking MongoDB...

netstat -ano | findstr :27017 >nul
if %errorlevel% neq 0 (
    echo WARNING: MongoDB is NOT running
    echo Try starting it from services or mongod
) else (
    echo MongoDB is running
)

:: =========================
:: BACKEND START
:: =========================
echo [3/3] Starting Backend...

cd ..
cd backend

if not exist server.js (
    echo ERROR: server.js not found in backend folder
    pause
    exit
)

if not exist node_modules (
    echo Installing backend dependencies...
    call npm install
)

start cmd /k "node server.js"

cd ..

:: =========================
:: FRONTEND START
:: =========================
echo Starting Frontend...

:: OPTION A: if frontend is static files served by backend
echo Assuming frontend is served by backend...

:: OPTION B: open browser directly
timeout /t 5 >nul
start http://localhost:5000

echo.
echo ==============================
echo  SYSTEM STARTED
echo ==============================
pause