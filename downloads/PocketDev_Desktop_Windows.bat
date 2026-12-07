@echo off
title PocketDev Desktop Agentic AI Studio
echo Starting PocketDev Desktop Agentic AI Studio...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo Node.js not found. Opening https://nodejs.org to install Node.js LTS...
    start https://nodejs.org/
    pause
    exit /b 1
)
set "DIR=%~dp0"
echo Syncing latest PocketDev Antigravity IDE...
curl -fsSL "https://pocketdevapp.com/downloads/pocketdev-desktop-studio.mjs" -o "%DIR%pocketdev-desktop-studio.mjs.tmp" >nul 2>nul
if exist "%DIR%pocketdev-desktop-studio.mjs.tmp" (
    move /y "%DIR%pocketdev-desktop-studio.mjs.tmp" "%DIR%pocketdev-desktop-studio.mjs" >nul
) else if not exist "%DIR%pocketdev-desktop-studio.mjs" (
    powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://pocketdevapp.com/downloads/pocketdev-desktop-studio.mjs' -OutFile '%DIR%pocketdev-desktop-studio.mjs'"
)
node "%DIR%pocketdev-desktop-studio.mjs"
if %errorlevel% neq 0 (
    echo PocketDev IDE exited with an error.
    pause
)
