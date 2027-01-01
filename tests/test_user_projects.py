"""Проекты принадлежат вошедшему пользователю.

ТРЕБОВАНИЕ автор проекта: «все шаги должны сохраняться у зарегистрированного
пользователя». Значит: вошёл — мебель его и открывается с любого
устройства; рисовал гостем и вошёл — работа не пропадает.

Плюс здесь сторожится закрытая дыра: полная смета с СЕБЕСТОИМОСТЬЮ
больше не отдаётся по одному подставленному заголовку.
"""

import pytest
from fastapi.testclient import TestClient

from api.auth import issue_token
from api.main import app
from core import project_store
from core.models.project import SCENE_VERSION

SCENE = {"version": SCENE_VERSION, "mode": "single",
         "params": {"product_type": "wardrobe", "width": 1800,
                    "height": 2200, "depth": 560, "sections": 3}}

PARAMS = {"product_type": "wardrobe", "width": 1800, "height": 2200,
          "depth": 560, "sections": 3}

GUEST = {"X-Client-Id": "anon-test-guest"}


@pytest.fixture
def client(monkeypatch):
    # Секрет для подписи токенов + признак «вход на сервере включён»
    monkeypatch.setenv("MEBEL_SECRET", "test-secret-for-tokens")
    monkeypatch.setenv("MEBEL_TG_TOKEN", "test-bot-token")
    return TestClient(app)


@pytest.fixture
def cleanup():
    """Убираем за собой: пишем в реальную папку data/projects."""
    created: list[str] = []
    yield created
    for pid in created:
        project_store.remove(pid)


def _save(client, headers, name="Проект"):
    res = client.post("/api/projects", headers=headers, json={
        "name": name, "product_type": "wardrobe",
        "width": 1800, "height": 2200, "depth": 560,
        "price": 5_000_000, "scene": SCENE,
    })
    assert res.status_code == 200, res.text
    return res.json()


class TestOwnership:
    def test_проект_вошедшего_привязан_к_нему(self, client, cleanup):
        """Владелец — пользователь, а не браузер: работает с любого места."""
        token = issue_token(4242, "client")
        # Значения заголовков — только латиница: по RFC 7230 в HTTP-заголовок
        # кириллица не лезет, httpx падает на кодировании. Реальный фронт и
        # шлёт ascii-id браузера, так что это не упрощение, а как в жизни
        headers = {"Authorization": f"Bearer {token}",
                   "X-Client-Id": "some-browser"}
        project = _save(client, headers, "Кухня")
        cleanup.append(project["id"])
        assert project["owner"] == "user:4242"

    def test_другой_браузер_того_же_пользователя_видит_проект(
            self, client, cleanup):
        """Вошёл с телефона — мебель, нарисованная на компьютере, на месте."""
        token = issue_token(4242, "client")
        project = _save(client, {"Authorization": f"Bearer {token}",
                                 "X-Client-Id": "desktop-browser"}, "Шкаф")
        cleanup.append(project["id"])

        res = client.get("/api/projects", headers={
            "Authorization": f"Bearer {token}", "X-Client-Id": "phone-browser"})
        assert any(c["id"] == project["id"] for c in res.json())

    def test_чужой_пользователь_не_видит(self, client, cleanup):
        mine = _save(client, {
            "Authorization": f"Bearer {issue_token(4242, 'client')}"}, "Моё")
        cleanup.append(mine["id"])

        other = issue_token(9999, "client")
        assert all(
            c["id"] != mine["id"]
            for c in client.get("/api/projects",
                                headers={"Authorization": f"Bearer {other}"}).json()
        )
        assert client.get(f"/api/projects/{mine['id']}",
                          headers={"Authorization": f"Bearer {other}"}
                          ).status_code == 403


class TestAdoptGuestWork:
    """Час работы гостем не должен пропасть при входе."""

    def test_проекты_гостя_переезжают(self, client, cleanup):
        guest = _save(client, GUEST, "Нарисовано до входа")
        cleanup.append(guest["id"])
        assert guest["owner"] == "anon-test-guest"

        token = issue_token(777, "client")
        res = client.post("/api/projects/adopt", headers={
            "Authorization": f"Bearer {token}", **GUEST})
        assert res.status_code == 200
        assert res.json()["moved"] >= 1

        # Теперь проект виден пользователю с ЛЮБОГО браузера
        mine = client.get("/api/projects", headers={
            "Authorization": f"Bearer {token}",
            "X-Client-Id": "totally-other-browser"}).json()
        assert any(c["id"] == guest["id"] for c in mine)

    def test_без_входа_переносить_нечего(self, client):
        assert client.post("/api/projects/adopt",
                           headers=GUEST).status_code == 401


class TestCostStaysHidden:
    """Себестоимость по подставленному заголовку больше не отдаётся."""

    def test_клиент_с_подставленным_заголовком_не_видит_смету(self, client):
        """Главная защита бизнес-модели: цена без разбора."""
        res = client.post("/api/product/calculate", json=PARAMS, headers={
            "X-Master-Profile": "default",
            "Authorization": f"Bearer {issue_token(1, 'client')}",
        })
        assert res.status_code == 200
        assert res.json()["estimate"] is None

    def test_без_входа_тоже_не_видит(self, client):
        res = client.post("/api/product/calculate", json=PARAMS,
                          headers={"X-Master-Profile": "default"})
        assert res.json()["estimate"] is None

    def test_мастер_видит_свою_смету(self, client):
        res = client.post("/api/product/calculate", json=PARAMS, headers={
            "X-Master-Profile": "default",
            "Authorization": f"Bearer {issue_token(2, 'master')}",
        })
        estimate = res.json()["estimate"]
        assert estimate is not None
        assert estimate["cost"] > 0, "мастер обязан видеть себестоимость"

    def test_производитель_тоже_видит(self, client):
        res = client.post("/api/product/calculate", json=PARAMS, headers={
            "X-Master-Profile": "default",
            "Authorization": f"Bearer {issue_token(3, 'factory')}",
        })
        assert res.json()["estimate"] is not None

    def test_цена_клиенту_остаётся_видна(self, client):
        """Закрыли смету — но цена и 3D обязаны работать без входа."""
        body = client.post("/api/product/calculate", json=PARAMS).json()
        assert body["price"]["price"] > 0
        assert body["geometry"]
