"""Подключение к PostgreSQL.

СТРОКА ПОДКЛЮЧЕНИЯ БЕРЁТСЯ ИЗ ОКРУЖЕНИЯ и нигде в коде не хранится.
Это не формальность: пароль в репозитории — это пароль, который навсегда
остался в истории git, даже если его потом стёрли. На сервере он лежит
в `.env` рядом с проектом, а `.env` не в репозитории.

ПОЧЕМУ ЭТО ЗАОДНО РЕШАЕТ ЗАДАЧУ автор проекта «чтобы к базе не подключаться
заново после обновления»: `git pull` тянет только код, `.env` он не
трогает. Обновление кода не может разорвать связь с базой.
"""

import os
from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

# Local development fallback; set MEBEL_DB for your own database.
DEFAULT_DSN = "postgresql+psycopg://mebel@localhost:15432/mebel"


def dsn() -> str:
    """Строка подключения. `MEBEL_DB` задаётся в .env на сервере."""
    return os.environ.get("MEBEL_DB", DEFAULT_DSN)


class Base(DeclarativeBase):
    """Базовый класс таблиц."""


# pool_pre_ping: домашний сервер может уснуть или перезапустить
# контейнер postgres. Без проверки живости первый запрос после этого
# упал бы у клиента, а не переподключился молча
engine = create_engine(dsn(), pool_pre_ping=True, future=True)

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False,
                           class_=Session)


@contextmanager
def session_scope() -> Iterator[Session]:
    """Сессия с автоматическим коммитом и откатом при ошибке."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
