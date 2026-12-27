@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo ============================================
echo   Nocturne Studio 실행 중...
echo   브라우저에서 http://localhost:3100 열기
echo ============================================
start "" http://localhost:3100
npm.cmd start
pause
