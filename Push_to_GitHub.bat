@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
set PYTHONUTF8=1
title MaxUps Quiz -- Google Sheets Sync ^& GitHub Deploy
cd /d "%~dp0"

echo ================================================================
echo   [MaxUps Quiz] Google Sheets Sync ^& GitHub Deploy
echo   Target Repo  : maxupacademy/MaxUps-Quiz (main)
echo   Google Sheet : 1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA
echo ================================================================
echo.
echo ระบบจะดึงข้อสอบและโครงสร้างหลักสูตรล่าสุดจาก Google Sheets
echo แยกไฟล์ออกเป็นชุดย่อยใต้ data\maxup\ แล้ว Push ขึ้น GitHub origin main
echo.

set "CONFIRM="
set /p "CONFIRM=ต้องการ Compile จาก Google Sheets และ Push ขึ้น GitHub หรือไม่? [Y/N]: "
if /i not "!CONFIRM!"=="Y" (
    echo.
    echo [CANCELLED] ยกเลิกการทำงาน ไม่มีการเปลี่ยนแปลงใดๆ
    pause
    exit /b 0
)

echo.
echo [0/3] ซิงก์โค้ดล่าสุดจาก GitHub (git pull --rebase)...
git pull --rebase --autostash origin main

echo.
echo [1/3] กำลังดาวน์โหลดและ Compile ข้อมูลสดจาก Google Sheets...
python compile_offline_db.py --source sheets
if errorlevel 1 (
    echo.
    echo [ERROR] Compile จาก Google Sheets ไม่สำเร็จ! ยกเลิกการ Push
    pause
    exit /b 1
)

echo.
echo [2/3] เตรียม Commit เฉพาะไฟล์ข้อสอบและระบบหลัก...
git add -- quiz-data-offline.js quiz-banks.json compile_offline_db.py sw.js data\taxonomy_syllabus.csv
if exist data\maxup git add -A -- data\maxup

git diff --staged --quiet
if not errorlevel 1 (
    echo [INFO] ไม่มีข้อมูลข้อสอบเปลี่ยนแปลง ข้ามการ Commit/Push
    pause
    exit /b 0
)

for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value 2^>nul') do set "dt=%%I"
if defined dt (
    set "STAMP=!dt:~0,4!-!dt:~4,2!-!dt:~6,2! !dt:~8,2!:!dt:~10,2!"
) else (
    set "STAMP=%date% %time%"
)
set "COMMIT_MSG=update: compile chunked quiz database (!STAMP!)"
echo [INFO] Commit: !COMMIT_MSG!
git commit -m "!COMMIT_MSG!"

echo.
echo [3/3] กำลัง Push ขึ้น GitHub origin main...
git push origin main
if errorlevel 1 (
    echo [RETRY] ดึงข้อมูลล่าสุดและ Push อีกครั้ง...
    git pull --rebase origin main
    git push origin main
)

echo.
echo [DONE] อัปเดตและ Push เรียบร้อยแล้ว!
pause
