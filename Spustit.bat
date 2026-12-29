@echo off
rem Spusti aplikaci Obecni agenda v samostatnem okne.
cd /d "%~dp0"
start "" "node_modules\electron\dist\electron.exe" .
