"""Окружение Alembic.

СТРОКА ПОДКЛЮЧЕНИЯ БЕРЁТСЯ ИЗ ОКРУЖЕНИЯ, а не из alembic.ini. Причина
та же, что в db/base.py: пароль не должен попасть в репозиторий. На
сервере он лежит в `.env`, который git не видит.

ЗАЧЕМ ВООБЩЕ МИГРАЦИИ. Чтобы обновление кода не требовало руками лезть
в базу. `git pull && alembic upgrade head` — и схема догнала код. Без
этого каждая правка таблицы была бы ручной операцией на живой базе,
то есть риском потерять данные клиентов.
"""

from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context

# Модели импортируются ДО обращения к metadata — иначе автогенерация
# не увидит таблицы
from db.base import Base, dsn
import db.models        # noqa: F401 — нужен ради регистрации таблиц

config = context.config
config.set_main_option("sqlalchemy.url", dsn())

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=dsn(), target_metadata=target_metadata,
        literal_binds=True, dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata,
            # compare_type: без него изменение типа колонки молча
            # не попадёт в миграцию
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
