@echo off
setlocal EnableExtensions
title Heliocentric Orrery - Windows Build

echo === Heliocentric Orrery - Windows Standalone Build ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found.
  echo Install Node.js LTS from https://nodejs.org/ and try again.
  goto :fail
)

pushd "%~dp0.."

echo [1/4] Installing web app dependencies...
call npm install --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo [ERROR] Step 1 failed while installing web app dependencies.
  popd
  goto :fail
)

echo.
echo [2/4] Building web app bundle...
call npm run build
if errorlevel 1 (
  echo.
  echo [ERROR] Step 2 failed while building the web app.
  popd
  goto :fail
)

echo.
echo [3/4] Copying built app into desktop\app...
if exist "desktop\app" rmdir /s /q "desktop\app"
xcopy /e /i /y "dist" "desktop\app" >nul
if errorlevel 1 (
  echo.
  echo [ERROR] Step 3 failed while copying files to desktop\app.
  popd
  goto :fail
)

popd
pushd "%~dp0"

echo.
echo [4/4] Installing Electron and packaging Windows .exe...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo.
  echo [ERROR] Step 4a failed while installing Electron.
  popd
  goto :fail
)

set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm run dist:win
if errorlevel 1 (
  echo.
  echo Standard packaging failed ^(often due to Windows symlink/code-sign limits without Admin^).
  echo Retrying without executable signing/editing...
  call npx electron-builder --win portable nsis --x64 -c.win.signAndEditExecutable=false
  if errorlevel 1 (
    echo.
    echo [ERROR] Step 4b failed while packaging the Windows .exe.
    popd
    goto :fail
  )
)

popd

echo.
echo === Done! ===
echo Your standalone Windows apps are ready in:
echo   desktop\release\Heliocentric-Orrery-Portable.exe
echo   desktop\release\Heliocentric-Orrery-Setup.exe
echo.
pause
exit /b 0

:fail
echo.
echo Build stopped. Keep this window open to check the error above.
pause
exit /b 1
