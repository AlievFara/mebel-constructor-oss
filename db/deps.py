"""Выдача сессии базы в эндпоинты FastAPI.

ПОЧЕМУ ОТДЕЛЬНЫМ ФАЙЛОМ: чтобы `api/main.py` не тащил за собой ни
движок, ни фабрику сессий — ему нужна только функция-зависимость.
"""

from collections.abc import Iterator

from sqlalchemy.orm import Session

from db.base import SessionLocal


def get_session() -> Iterator[Session]:
    """Сессия на один запрос. Закрывается всегда, даже при ошибке."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def db_available() -> bool:
    """Живая ли база.

    Нужна, чтобы сайт НЕ ПАДАЛ, когда база недоступна: конструктор
    работает и без неё (он считает раскрой из параметров), а главная
    просто покажет пустые списки вместо белого экрана. Домашний сервер
    иногда перезагружают — клиент об этом знать не должен.
    """
    from sqlalchemy import text

    try:
        with SessionLocal() as session:
            session.execute(text("SELECT 1"))
        return True
    except Exception:      # noqa: BLE001 — любая проблема = базы нет
        return False
