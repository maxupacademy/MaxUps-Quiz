@echo off
cd /d "%~dp0"
echo Starting RxCU MCQ (v341.9) on http://127.0.0.1:8356/?_v=341.9 ...
start "" "http://127.0.0.1:8356/?_v=341.9"
py -m http.server 8356 --bind 127.0.0.1 || python -m http.server 8356 --bind 127.0.0.1
pause
