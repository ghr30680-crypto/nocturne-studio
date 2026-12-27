@echo off
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist "%~dp0data" mkdir "%~dp0data"
"C:\Program Files\nodejs\node.exe" "%~dp0node_modules\tsx\dist\cli.mjs" "%~dp0server\index.ts" >> "%~dp0data\server.log" 2>&1
