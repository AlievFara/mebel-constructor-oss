"""Доступ к PDF-документации.

По бизнес-модели площадки (см. КонструкторМебели.docx): бесплатно —
3D и примерная цена, за деньги — чертежи, деталировка и карты раскроя.
До этих тестов документация отдавалась кому угодно одним запросом.

Отдельно проверяется, что БЕЗ переменной окружения всё работает как
раньше: локальная разработка и демо не должны требовать токенов.
"""

import pytest
from fastapi.testclient import TestClient

from api.main import app

PARAMS = {
    "product_type": "wardrobe", "width": 1600, "height": 2200,
    "depth": 560, "sections": 2,
}

DOC_TOKEN = "doc-access-token"
ADMIN_TOKEN = "admin-token"


@pytest.fixture
def client():
    return TestClient(app)


class TestGuardOff:
    """Гейт выключен — поведение как до правки."""

    def test_pdf_отдаётся(self, client, monkeypatch):
        monkeypatch.delenv("MEBEL_DOC_TOKEN", raising=False)
        res = client.post("/api/product/pdf", json=PARAMS)
        assert res.status_code == 200
        assert res.content[:4] == b"%PDF"


class TestGuardOn:
    @pytest.fixture(autouse=True)
    def _guard(self, monkeypatch):
        monkeypatch.setenv("MEBEL_DOC_TOKEN", DOC_TOKEN)
        monkeypatch.setenv("MEBEL_ADMIN_TOKEN", ADMIN_TOKEN)

    def test_без_оплаты_402(self, client):
        """402 Payment Required — это не ошибка, а «купите документацию»."""
        res = client.post("/api/product/pdf", json=PARAMS)
        assert res.status_code == 402
        assert "оплаты" in res.json()["detail"]

    def test_с_пропуском_отдаётся(self, client):
        res = client.post("/api/product/pdf", json=PARAMS,
                          headers={"X-Doc-Access": DOC_TOKEN})
        assert res.status_code == 200
        assert res.content[:4] == b"%PDF"

    def test_чужой_пропуск_не_работает(self, client):
        res = client.post("/api/product/pdf", json=PARAMS,
                          headers={"X-Doc-Access": "fake-token"})
        assert res.status_code == 402

    def test_карты_раскроя_только_мастеру(self, client):
        """Комплект мастера — его ноу-хау, за него клиент и платит."""
        res = client.post("/api/product/pdf?audience=master", json=PARAMS,
                          headers={"X-Doc-Access": DOC_TOKEN})
        assert res.status_code == 403

    def test_мастер_получает_свой_комплект(self, client):
        res = client.post(
            "/api/product/pdf?audience=master", json=PARAMS,
            headers={"X-Doc-Access": DOC_TOKEN,
                     "X-Master-Profile": "default"})
        assert res.status_code == 200
        assert res.content[:4] == b"%PDF"

    def test_админ_смотрит_без_пропуска(self, client):
        res = client.post("/api/product/pdf", json=PARAMS,
                          headers={"X-Admin-Token": ADMIN_TOKEN})
        assert res.status_code == 200

    def test_расчёт_и_3d_остаются_бесплатными(self, client):
        """Витрина обязана работать без всякой оплаты."""
        res = client.post("/api/product/calculate", json=PARAMS)
        assert res.status_code == 200
        body = res.json()
        assert body["geometry"], "3D должно приходить бесплатно"
        assert body["price"]["price"] > 0, "цена должна быть видна"
