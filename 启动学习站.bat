@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 正心工控 · 电气自动化星海 学习站（本地 V1）
echo.
echo  正在启动 正心工控学习站 本地 V1...
echo  启动后请保持这个黑窗口打开；关闭窗口即停止网站。
echo.
node server.mjs
if errorlevel 1 (
  echo.
  echo  启动失败。请确认本机已安装 Node.js 26+，并且 8788 端口没有被占用。
  echo  也可以在命令行里执行： set ZX_PORT=8789 ^&^& node server.mjs
  pause
)
