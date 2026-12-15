@echo off
title MaxUps Quiz - Local Demo Server
cd /d "%~dp0"
echo Starting MaxUps Quiz Local Demo at http://127.0.0.1:4173 ...
start "" "http://127.0.0.1:4173"
node server.js
