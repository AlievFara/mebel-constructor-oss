@echo off
rem Запуск ВСЕГО конструктора: API + сайт в двух окнах, затем открыть браузер
cd /d "%~dp0"
echo Запускаю API и сайт в отдельных окнах...
start "Мебель — API" cmd /k "cd /d %~dp0 && python -m uvicorn api.main:app --port 8000 --reload"
start "Мебель — Сайт" cmd /k "cd /d %~dp0web && set PATH=C:\Program Files\nodejs;%PATH% && npm run dev"
echo Жду 6 секунд, пока серверы поднимутся...
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
echo Готово. Конструктор откроется в браузере.
echo Чтобы остановить — закрой два окна ("API" и "Сайт").
