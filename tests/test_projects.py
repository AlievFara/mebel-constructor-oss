"""Сохранение проектов клиента.

Это фундамент платформы: по концепции заказ создаётся ИЗ проекта,
мастера смотрят проект, к нему привязаны ставки и документация. Поэтому
проверяется не только «сохранилось-открылось», но и границы: чужой
проект, мусорная сцена, попытка вылезти из папки по пути.
"""

import pytest
from fastapi.testclient import TestClient

from api.main import app
from core import project_store
from core.models.project import SCENE_VERSION

# Минимальная сцена: версия обязательна, остальное — состояние интерфейса
SCENE = {
    "version": SCENE_VERSION,
    "mode": "single",
    "params": {"product_type": "wardrobe", "width": 1800,
               "height": 2200, "depth": 560, "sections": 3},
    "room": {"width": 4000, "depth": 3200},
    "appearance": {"bodyColorHex": "#c9a165"},
}

ME = {"X-Client-Id": "client-aaa"}
SOMEONE_ELSE = {"X-Client-Id": "client-bbb"}


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def created(client):
    """Сохранённый проект, который убирается после теста.

    Пишем в реальную папку data/projects — мусор за собой убираем,
    иначе у автор проекта в «Моих проектах» будут висеть тестовые шкафы.
    """
    res = client.post("/api/projects", headers=ME, json={
        "name": "Шкаф в спальню", "product_type": "wardrobe",
        "price": 5_536_456, "scene": SCENE,
    })
    assert res.status_code == 200, res.text
    project = res.json()
    yield project
    project_store.remove(project["id"])


class TestSaveAndLoad:
    def test_проект_сохраняется_и_открывается(self, client, created):
        res = client.get(f"/api/projects/{created['id']}", headers=ME)
        assert res.status_code == 200
        body = res.json()
        # Сцена вернулась БЕЗ потерь — клиент увидит ровно то, что оставил
        assert body["scene"] == SCENE
        assert body["name"] == "Шкаф в спальню"
        assert body["price"] == 5_536_456

    def test_в_списке_нет_сцены(self, client, created):
        """Список рисуется без килобайтов состояния каждого проекта."""
        res = client.get("/api/projects", headers=ME)
        assert res.status_code == 200
        card = next(c for c in res.json() if c["id"] == created["id"])
        assert "scene" not in card
        assert card["product_type"] == "wardrobe"

    def test_перезапись_сохраняет_id(self, client, created):
        res = client.put(f"/api/projects/{created['id']}", headers=ME, json={
            "name": "Шкаф в спальню (правка)", "product_type": "wardrobe",
            "price": 6_000_000,
            "scene": {**SCENE, "room": {"width": 5000, "depth": 3000}},
        })
        assert res.status_code == 200
        assert res.json()["id"] == created["id"]
        assert res.json()["scene"]["room"]["width"] == 5000

    def test_удаление(self, client, created):
        assert client.delete(
            f"/api/projects/{created['id']}", headers=ME).status_code == 200
        assert client.get(
            f"/api/projects/{created['id']}", headers=ME).status_code == 404


class TestOwnership:
    def test_чужой_проект_не_открыть(self, client, created):
        res = client.get(f"/api/projects/{created['id']}",
                         headers=SOMEONE_ELSE)
        assert res.status_code == 403

    def test_чужой_проект_не_переписать(self, client, created):
        res = client.put(f"/api/projects/{created['id']}",
                         headers=SOMEONE_ELSE,
                         json={"name": "Взлом", "scene": SCENE})
        assert res.status_code == 403

    def test_в_списке_только_свои(self, client, created):
        res = client.get("/api/projects", headers=SOMEONE_ELSE)
        assert all(c["id"] != created["id"] for c in res.json())


class TestBadInput:
    def test_сцена_без_версии_не_сохраняется(self, client):
        """Иначе через год неизвестно, по каким правилам её читать."""
        res = client.post("/api/projects", headers=ME,
                          json={"name": "Без версии", "scene": {"mode": "single"}})
        assert res.status_code == 422

    def test_сцена_из_будущего_не_сохраняется(self, client):
        res = client.post("/api/projects", headers=ME, json={
            "name": "Из будущего",
            "scene": {**SCENE, "version": SCENE_VERSION + 5},
        })
        assert res.status_code == 422

    def test_путь_наружу_не_проходит(self, client):
        """id склеивается с путём файла — обход папки должен отбиваться.

        Голый `../catalog` здесь не проверяем: HTTP-клиент нормализует
        такой адрес ещё до сервера и запрос уходит на другой эндпоинт.
        Опасен именно закодированный вид, который доезжает до обработчика.
        """
        for bad in ("..%2Fcatalog", "%2E%2E%2Fcatalog", "a" * 200, "ЩЩЩ"):
            res = client.get(f"/api/projects/{bad}", headers=ME)
            assert res.status_code in (404, 422), f"{bad} -> {res.status_code}"

    def test_id_проверяется_в_хранилище(self):
        with pytest.raises(ValueError):
            project_store._safe_id("../../data/catalog")
