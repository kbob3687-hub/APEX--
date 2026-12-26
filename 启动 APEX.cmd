@echo off
setlocal
set "GAME=%~dp0APEX.html"
if not exist "%GAME%" (
 echo APEX.html is missing. Extract the full APEX directory before launching.
 pause
 exit /b 1
)
set "PAGE=file:///%GAME:\=/%"
for %%B in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
 if exist "%%~B" (
  start "" "%%~B" --start-maximized --new-window "%PAGE%"
  exit /b 0
 )
)
start "" "%GAME%"



