@echo off
cd /d "%~dp0"
setlocal
set PYTHONUTF8=1
chcp 65001 >nul
python compile_offline_db.py --menu
pause
