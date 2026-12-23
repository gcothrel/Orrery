@echo off
setlocal
echo === Heliocentric Orrery - Windows Standalone Build ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to build the .exe. Download it from https://nodejs.org/
  pause
  exit /b 1
)

cd /d "%~dp0.."
echo [1/4] Installing web app dependencies...
call npm install
if errorlevel 1 exit /b 1

echo [2/4] Building web app bundle...
call npm run build
if errorlevel 1 exit /b 1

echo [3/4] Copying built app into desktop\app...
if exist "desktop\app" rmdir /s /q "desktop\app"
xcopy /e /i /y "dist" "desktop\app" >nul

cd /d "%~dp0"
echo [4/4] Installing Electron and packaging Windows .exe...
call npm install
if errorlevel 1 exit /b 1
call npm run dist:win
if errorlevel 1 exit /b 1

echo.
echo Done! Your standalone Windows apps are in:
echo   desktop\release\Heliocentric-Orrery-Portable.exe
echo   desktop\release\Heliocentric-Orrery-Setup.exe
echo.
pause
