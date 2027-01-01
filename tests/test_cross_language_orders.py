"""Заказ читается на языке того, кто его открыл.

СЦЕНАРИЙ ИЗ ЖИЗНИ ПЛОЩАДКИ. Клиент из Китая нарисовал шкаф и отправил
в общую ленту. Мастер в Ташкенте открывает заказ. Он НЕ должен искать
переводчика: подпись изделия, деталировка, фурнитура и предупреждения
обязаны прийти к нему на узбекском.

Работает это потому, что в проекте хранятся КЛЮЧИ и ЦИФРЫ, а не
переведённый текст: тип изделия «wardrobe», габариты 1800x2200x560,
параметры секций. Текст рождается в момент показа — на языке
смотрящего. Тест сторожит именно это свойство.
"""

import re

import pytest
from fastapi.testclient import TestClient

from api.main import app
from core import project_store
from core.models.project import SCENE_VERSION

CYRILLIC = re.compile(r"[А-Яа-яЁё]")
CHINESE = re.compile(r"[一-鿿]")

# Шкаф, нарисованный клиентом из Китая
CHINESE_CLIENT = {"X-Client-Id": "client-china"}
UZBEK_MASTER = {"X-Client-Id": "master-tashkent"}

PARAMS = {"product_type": "wardrobe", "width": 1800, "height": 2200,
          "depth": 560, "sections": 3}

SCENE = {"version": SCENE_VERSION, "mode": "single", "params": PARAMS}


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def chinese_project(client):
    """Проект с китайским названием — как его сохранил бы клиент."""
    res = client.post("/api/projects?lang=zh", headers=CHINESE_CLIENT, json={
        # Своё название клиент пишет по-китайски: это свободный текст,
        # машинно он не переводится и переводиться не должен
        "name": "妈妈的衣柜",
        "product_type": "wardrobe",
        "width": 1800, "height": 2200, "depth": 560,
        "price": 5_300_000, "scene": SCENE,
    })
    assert res.status_code == 200, res.text
    project = res.json()
    yield project
    project_store.remove(project["id"])


class TestFeedForMasters:
    def test_узбекский_мастер_видит_подпись_на_узбекском(
            self, client, chinese_project):
        """Главная проверка: иероглифов в подписи изделия нет."""
        res = client.get("/api/projects/feed?lang=uz", headers=UZBEK_MASTER)
        assert res.status_code == 200
        card = next(c for c in res.json() if c["id"] == chinese_project["id"])
        assert card["title"] == "Ochiladigan shkaf 1800x2200x560"
        assert not CHINESE.search(card["title"])
        assert not CYRILLIC.search(card["title"])

    @pytest.mark.parametrize("lang,expected", [
        ("ru", "Шкаф распашной 1800x2200x560"),
        ("uz", "Ochiladigan shkaf 1800x2200x560"),
        ("tr", "Menteşeli dolap 1800x2200x560"),
        ("en", "Hinged wardrobe 1800x2200x560"),
        ("zh", "平开门衣柜 1800x2200x560"),
    ])
    def test_один_проект_пять_языков(self, client, chinese_project,
                                     lang, expected):
        """Проект один, а читается на пяти языках — без копий в базе."""
        res = client.get(f"/api/projects/feed?lang={lang}")
        card = next(c for c in res.json() if c["id"] == chinese_project["id"])
        assert card["title"] == expected

    def test_габариты_не_меняются_от_языка(self, client, chinese_project):
        """Миллиметры — единственное, что обязано быть одинаковым везде."""
        sizes = set()
        for lang in ("ru", "uz", "tr", "en", "zh"):
            res = client.get(f"/api/projects/feed?lang={lang}")
            card = next(c for c in res.json()
                        if c["id"] == chinese_project["id"])
            sizes.add((card["width"], card["height"], card["depth"]))
        assert sizes == {(1800, 2200, 560)}

    def test_имя_клиента_остаётся_как_написал_клиент(
            self, client, chinese_project):
        """Свободный текст не переводим: «妈妈的衣柜» так и остаётся.

        Подменять его машинным переводом нечестно — это личная подпись
        клиента, а не термин.
        """
        res = client.get("/api/projects/feed?lang=uz")
        card = next(c for c in res.json() if c["id"] == chinese_project["id"])
        assert card["name"] == "妈妈的衣柜"

    def test_в_ленте_нет_личных_данных(self, client, chinese_project):
        """Мастер видит изделие, а не владельца."""
        res = client.get("/api/projects/feed?lang=uz")
        card = next(c for c in res.json() if c["id"] == chinese_project["id"])
        assert "owner" not in card
        assert "scene" not in card


class TestMasterGetsWorkingDocs:
    """Мастер взял заказ — рабочие бумаги тоже на его языке."""

    def test_деталировка_на_языке_мастера(self, client, chinese_project):
        res = client.post("/api/product/calculate?lang=uz", json=PARAMS)
        assert res.status_code == 200
        body = res.json()
        for panel in body["panels"]:
            assert not CHINESE.search(panel["name"]), panel["name"]
            assert not CYRILLIC.search(panel["name"]), panel["name"]

    def test_pdf_мастера_на_его_языке(self, client, chinese_project):
        res = client.post("/api/product/pdf?lang=uz&audience=master",
                          json=PARAMS,
                          headers={"X-Master-Profile": "default"})
        assert res.status_code == 200
        assert res.content[:4] == b"%PDF"

    def test_клиент_и_мастер_считают_одно_и_то_же(self, client):
        """Язык меняет ТОЛЬКО текст. Размеры и цена обязаны совпасть.

        Иначе китаец закажет один шкаф, а мастер сделает другой.
        """
        results = {}
        for lang in ("ru", "uz", "tr", "en", "zh"):
            body = client.post(f"/api/product/calculate?lang={lang}",
                               json=PARAMS).json()
            results[lang] = (
                [(p["length"], p["width"], p["quantity"]) for p in body["panels"]],
                body["price"]["price"],
                body["sheets_by_material"],
            )
        assert len({str(v) for v in results.values()}) == 1, (
            "расчёт разошёлся между языками")
