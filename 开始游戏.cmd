@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22 或更新版本，再打开此文件。
  pause
  exit /b 1
)
echo 奶娃大战僵尸正在启动。
echo 游玩地址：http://127.0.0.1:4173/
echo 请保留这个窗口；关闭窗口或按 Ctrl+C 可停止游戏服务。
start "" /b powershell -NoProfile -Command "Start-Sleep -Milliseconds 1500; Start-Process 'http://127.0.0.1:4173/'"
node scripts\serve.mjs
pause
