@echo off
rem Запуск фронтенда (сайт) конструктора мебели
title Мебель — Сайт (порт 5173)
cd /d "%~dp0web"
set "PATH=C:\Program Files\nodejs;%PATH%"
echo Запускаю сайт на http://localhost:5173 ...
call npm run dev
pause
