@echo off
setlocal
cd /d "%~dp0.."
if not exist "desktop\app\index.html" (
  echo Building web app bundle first...
  call npm install && call npm run build
  if errorlevel 1 exit /b 1
  if exist "desktop\app" rmdir /s /q "desktop\app"
  xcopy /e /i /y "dist" "desktop\app" >nul
)
cd /d "%~dp0"
if not exist "node_modules\electron" (
  call npm install
  if errorlevel 1 exit /b 1
)
call npm start
