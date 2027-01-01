"""Права администратора: кто и что вправе делать с ролями.

ПОЧЕМУ ЭТИ ТЕСТЫ ВАЖНЕЕ ОБЫЧНЫХ. Ошибка в расчёте полки — это одна
испорченная деталь. Ошибка здесь — это чужой человек, назначивший себя
администратором площадки: он поменяет цены, одобрит кого угодно и
заблокирует владельца. Поэтому каждая ручка админки проверяется на то,
что она ОТКАЗЫВАЕТ: гостю, клиенту, мастеру.

База в тестах не поднимается — проверяем то, что можно проверить без
неё: разбор списка админов, логику назначения владельца и правила,
записанные в коде.
"""

import importlib
import os

import pytest


@pytest.fixture()
def admin_module():
    """Модуль админки. Импортируется только если есть SQLAlchemy."""
    pytest.importorskip("sqlalchemy")
    return importlib.import_module("api.admin")


class TestСписокАдминов:
    """Владелец узнаётся по telegram-id из окружения."""

    def test_пустая_переменная_никого_не_делает_админом(
            self, admin_module, monkeypatch):
        monkeypatch.delenv(admin_module.ADMIN_TG_ENV, raising=False)
        assert admin_module.admin_tg_ids() == set()

    def test_разбирает_список_через_запятую(self, admin_module, monkeypatch):
        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "111, 222;333")
        assert admin_module.admin_tg_ids() == {111, 222, 333}

    def test_мусор_игнорируется(self, admin_module, monkeypatch):
        """Опечатка в .env не должна ронять вход на сайт."""
        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "abc, 42, ,")
        assert admin_module.admin_tg_ids() == {42}


class TestНазначениеВладельца:
    """Роль админа выдаётся сама — только по списку из окружения."""

    def test_свой_id_получает_админа(self, admin_module, monkeypatch):
        from db.models import Role, User

        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "241739821")
        user = User(tg_id=241739821, role=Role.client)
        assert admin_module.ensure_owner_role(user) is True
        assert user.role == Role.admin

    def test_чужой_id_остаётся_клиентом(self, admin_module, monkeypatch):
        """Главная проверка файла: посторонний админом не станет."""
        from db.models import Role, User

        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "241739821")
        user = User(tg_id=999, role=Role.client)
        assert admin_module.ensure_owner_role(user) is False
        assert user.role == Role.client

    def test_заявка_гасится_при_назначении(self, admin_module, monkeypatch):
        from db.models import Role, User

        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "7")
        user = User(tg_id=7, role=Role.client, wants_role=Role.master)
        admin_module.ensure_owner_role(user)
        assert user.wants_role is None

    def test_повторный_вход_ничего_не_меняет(self, admin_module, monkeypatch):
        from db.models import Role, User

        monkeypatch.setenv(admin_module.ADMIN_TG_ENV, "7")
        user = User(tg_id=7, role=Role.admin)
        assert admin_module.ensure_owner_role(user) is False


class TestРучкиЗакрыты:
    """Каждая ручка админки обязана требовать роль администратора."""

    def test_все_ручки_зависят_от_require_admin(self, admin_module):
        """Забыть `Depends(require_admin)` на новой ручке — открыть дыру.

        Тест читает сам роутер: любая ручка, у которой нет зависимости
        от `require_admin`, роняет сборку. Это дешевле, чем вспоминать
        о правиле при каждой правке.
        """
        for route in admin_module.router.routes:
            names = [
                d.call.__name__ for d in route.dependant.dependencies
                if getattr(d, "call", None) is not None
            ]
            assert "require_admin" in names, (
                f"ручка {route.path} не требует роли администратора"
            )

    def test_путь_админки_отделён(self, admin_module):
        """Админка живёт под своим префиксом — её легко закрыть прокси."""
        assert admin_module.router.prefix == "/api/site/admin"


class TestПравилаБезопасности:
    """Правила, записанные прямо в коде: их легко сломать правкой."""

    def test_нельзя_снять_админа_с_себя(self, admin_module):
        import inspect

        src = inspect.getsource(admin_module.set_role)
        assert "admin.id" in src and "422" in src, (
            "потеряна защита: администратор может понизить сам себя и "
            "оставить площадку без владельца"
        )

    def test_блокировка_снимает_с_витрины(self, admin_module):
        import inspect

        src = inspect.getsource(admin_module.set_active)
        assert "is_approved = False" in src, (
            "заблокированный обязан исчезать с витрины: клиент не должен "
            "писать тому, кто уже не работает"
        )

    def test_профиль_не_удаляется_при_смене_роли(self, admin_module):
        import inspect

        src = inspect.getsource(admin_module.set_role)
        assert "session.delete" not in src, (
            "работы мастера удалять нельзя: он может вернуться"
        )


class TestЗаявкаНаРоль:
    """Заявка не должна сама менять роль."""

    def test_заявка_только_ставит_очередь(self):
        pytest.importorskip("sqlalchemy")
        import inspect

        from api import site

        src = inspect.getsource(site.apply_for_role)
        assert "wants_role" in src
        assert "user.role =" not in src, (
            "заявка обязана только ставить в очередь: роль выдаёт "
            "администратор, иначе допуск выдаёт себе кто угодно"
        )

    def test_роли_ограничены(self):
        pytest.importorskip("sqlalchemy")
        import inspect

        from api import site

        src = inspect.getsource(site.apply_for_role)
        assert '"master", "factory"' in src, (
            "через заявку нельзя просить роль администратора"
        )


def test_переменная_окружения_описана_в_deploy():
    """Забытая переменная = владелец без доступа после переустановки."""
    from pathlib import Path

    deploy = Path(__file__).resolve().parent.parent / "DEPLOY.md"
    if not deploy.exists():
        pytest.skip("DEPLOY.md ещё нет")
    assert "MEBEL_ADMIN_TG" in deploy.read_text(encoding="utf-8"), (
        "MEBEL_ADMIN_TG не описан в DEPLOY.md: после переустановки "
        "сервера владелец не сможет войти в админку"
    )


def test_переменная_окружения_описана_в_env_примере():
    """То же для .env.example, если он есть."""
    from pathlib import Path

    example = Path(__file__).resolve().parent.parent / ".env.example"
    if not example.exists():
        pytest.skip(".env.example ещё нет")
    assert "MEBEL_ADMIN_TG" in example.read_text(encoding="utf-8")
