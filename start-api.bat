@echo off
rem Запуск бэкенда (API) конструктора мебели
title Мебель — API (порт 8000)
cd /d "%~dp0"
echo Запускаю API на http://localhost:8000 ...
python -m uvicorn api.main:app --port 8000 --reload
pause
