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
set DIR=%~dp0
if not exist "%DIR%pocketdev-desktop-studio.mjs" (
    echo Downloading latest PocketDev Desktop Studio...
    powershell -Command "Invoke-WebRequest -Uri 'https://pocketdevapp.com/downloads/pocketdev-desktop-studio.mjs' -OutFile '%DIR%pocketdev-desktop-studio.mjs'"
)
node "%DIR%pocketdev-desktop-studio.mjs"
