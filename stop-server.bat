@echo off
chcp 65001 >nul
echo Nocturne Studio 백그라운드 서버를 종료합니다...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3100 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
echo 완료되었습니다.
pause
