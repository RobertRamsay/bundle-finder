@echo off
if not exist "%~dp0fetch.ps1" (
  echo.
  echo  Bundle Finder has to be unzipped first.
  echo  Close this window, right-click the zip file, choose "Extract All...",
  echo  then open the extracted BundleFinder folder and double-click Update bundles.cmd there.
  echo.
  pause
  exit /b 1
)
cd /d "%~dp0"
echo Fetching bundles from itch.io (the first run takes a few minutes; later runs use the cache)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0fetch.ps1" %*
if errorlevel 1 (
  echo.
  echo Something went wrong: see the message above.
  pause
  exit /b 1
)
start "" "%~dp0index.html"
