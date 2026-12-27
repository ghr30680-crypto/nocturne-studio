@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo ======================================================
echo   Nocturne Studio + 모바일 개인 HTTPS 터널 시작 중...
echo   - PC 접속: http://localhost:3100
echo   - 모바일 접속: 아래 표시되는 https://...trycloudflare.com
echo ======================================================
start "Nocturne Studio Server" cmd /k "cd /d "%~dp0" && set PATH=C:\Program Files\nodejs;%PATH% && npm.cmd start"
timeout /t 3 /nobreak >nul
if exist "%~dp0bin\cloudflared.exe" (
  "%~dp0bin\cloudflared.exe" tunnel --url http://localhost:3100
) else (
  cloudflared tunnel --url http://localhost:3100
)
pause
