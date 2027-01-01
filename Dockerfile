# Сборка сайта ПриветМакет: фронт собирается, бэкенд его раздаёт.
#
# ПОЧЕМУ ОДИН КОНТЕЙНЕР, А НЕ ДВА. Фронт после сборки — это папка со
# статикой, ей не нужен свой процесс. FastAPI раздаёт её сам, и на
# домашнем сервере это на один контейнер и один порт меньше.
#
# ПОЧЕМУ ДВЕ СТАДИИ. В финальный образ не должны попасть ни node_modules
# (сотни мегабайт), ни исходники фронта. В нём только собранная статика
# и Python-рантайм.

# --- Стадия 1: сборка фронта ---
FROM node:22-alpine AS web
WORKDIR /build

# Сначала только манифесты: слой с зависимостями пересобирается лишь
# когда меняется package.json, а не на каждую правку кода
COPY web/package*.json ./
RUN npm ci

COPY web/ ./
# tsc здесь ОБЯЗАТЕЛЕН (он в npm run build): пусть сборка падает на
# сервере, а не отдаёт клиенту сломанный интерфейс
RUN npm run build

# --- Стадия 2: рантайм ---
FROM python:3.12-slim

# Шрифты для PDF: без них генерация документации падает.
# fonts-dejavu-core — латиница и кириллица (core/pdf/fonts.py ищет его
# вторым в списке), fonts-arphic-uming — китайские иероглифы
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        fonts-dejavu-core fonts-arphic-uming \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Ядро, API, слой базы, миграции
COPY core/ ./core/
COPY api/ ./api/
COPY db/ ./db/
COPY alembic/ ./alembic/
COPY alembic.ini .
COPY tools/ ./tools/
COPY tests/ ./tests/

# Собранный фронт из первой стадии
COPY --from=web /build/dist ./web/dist

# Каталог материалов и проекты клиентов лежат в томе (см. compose):
# при обновлении образа данные не должны теряться
RUN mkdir -p /app/data/textures /app/data/projects

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

EXPOSE 8100

# Миграции применяются при СТАРТЕ контейнера, а не при сборке: схема
# базы догоняет код автоматически, руками в базу лезть не нужно
CMD ["sh", "-c", "alembic upgrade head && uvicorn api.main:app --host 0.0.0.0 --port 8100"]
