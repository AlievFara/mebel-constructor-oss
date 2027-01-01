"""Права доступа API площадки.

ПОЧЕМУ эти тесты существуют: конструктор встаёт на сайт маркетплейса,
где у мастеров общие эндпоинты. Один незакрытый метод — и конкурент
правит чужие цены или видит чужую наценку. Проверяем именно то, что
уже один раз было сломано.
"""

import os

import pytest
from fastapi.testclient import TestClient

from api.main import app
from core.models.pricing import (
    PriceProfile,
    WorkRates,
    delete_profile,
    save_profile,
)

# Только ASCII: HTTP-заголовок кириллицу не переносит
TOKEN = "test-secret-token"


@pytest.fixture
def client(monkeypatch):
    """Клиент API с включённой охраной админа.

    На проде токен задан переменной окружения; локально его нет и
    дашборд открыт — поэтому в тесте выставляем явно, иначе проверяли
    бы не то поведение, что на сервере.
    """
    monkeypatch.setenv("MEBEL_ADMIN_TOKEN", TOKEN)
    return TestClient(app)


@pytest.fixture
def master():
    """Мастер на площадке со своей наценкой.

    После теста профиль убирается: `save_profile` пишет в РЕАЛЬНЫЙ
    `data/catalog.json` площадки, и тестовый мастер иначе остался бы
    в вилке цен на витрине.
    """
    profile = save_profile(PriceProfile(
        id="test_master", master_name="Тест Мастеров", city="Ташкент",
        rates=WorkRates(margin_pct=37, cut_per_m=11_000),
    ))
    yield profile
    delete_profile(profile.id)


class TestMasterProfileAccess:
    def test_витрина_не_отдаёт_расценки(self, client, master):
        """Список мастеров — имя и город, без наценки и цен работ."""
        res = client.get("/api/masters")
        assert res.status_code == 200
        cards = res.json()
        assert cards, "мастера должны быть в списке"
        for card in cards:
            assert "rates" not in card, "расценки утекли на витрину"
            assert set(card) == {"id", "master_name", "city"}

    def test_профиль_с_расценками_требует_токен(self, client, master):
        assert client.get(f"/api/master/{master.id}").status_code == 401

    def test_профиль_с_токеном_доступен(self, client, master):
        res = client.get(f"/api/master/{master.id}",
                         headers={"X-Admin-Token": TOKEN})
        assert res.status_code == 200
        assert res.json()["rates"]["margin_pct"] == 37

    def test_чужие_расценки_без_токена_не_перепишешь(self, client, master):
        """Главная дыра: любой мог управлять ценами конкурента."""
        res = client.put(f"/api/master/{master.id}", json={
            "id": master.id, "master_name": "Взломанный",
            "rates": WorkRates(margin_pct=0).model_dump(),
        })
        assert res.status_code == 401
        # Наценка на месте — правка не прошла
        from core.models.pricing import PROFILES
        assert PROFILES[master.id].rates.margin_pct == 37

    def test_с_токеном_правка_проходит(self, client, master):
        """Дашборд обязан продолжать работать как раньше."""
        res = client.put(
            f"/api/master/{master.id}",
            headers={"X-Admin-Token": TOKEN},
            json={"id": master.id, "master_name": "Тест Мастеров",
                  "city": "Ташкент",
                  "rates": WorkRates(margin_pct=42).model_dump()},
        )
        assert res.status_code == 200
        assert res.json()["rates"]["margin_pct"] == 42


class TestClientNeverSeesCost:
    """Себестоимость не должна утекать на витрину ни при каких условиях."""

    PARAMS = {
        "product_type": "wardrobe", "width": 1800, "height": 2200,
        "depth": 560, "sections": 3,
    }

    def test_расчёт_без_профиля_без_сметы(self, client):
        res = client.post("/api/product/calculate", json=self.PARAMS)
        assert res.status_code == 200
        body = res.json()
        assert body["estimate"] is None, "клиент получил смету"
        # В цене витрины есть только итог и вилка
        assert set(body["price"]) == {
            "price", "price_from", "price_to", "masters", "currency"}

    def test_ставки_мастеров_без_расценок(self, client, master):
        res = client.post("/api/product/quotes", json=self.PARAMS)
        assert res.status_code == 200
        for quote in res.json():
            assert set(quote) == {
                "profile_id", "master_name", "city", "price"}
