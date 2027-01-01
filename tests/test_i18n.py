"""Полнота перевода: пять языков площадки.

ГЛАВНЫЙ ТЕСТ ЗДЕСЬ — `test_ни_одной_кириллицы`. Он прогоняет ВСЕ
образцы изделий из самопроверки во всех языках и требует, чтобы в
названиях деталей, фурнитуры и в предупреждениях не осталось русских
букв. Это и есть механическая гарантия «ни одной дыры»: добавили новую
деталь в ядро и забыли слово в словаре — тест краснеет сразу, а не
через полгода у мастера в Ташкенте.

Русский проверяется отдельно: он обязан проходить НАСКВОЗЬ без единого
изменения, иначе перевод сломает то, что работает.
"""

import re

import pytest
from fastapi.testclient import TestClient

from api.main import app
from core.i18n import normalize_lang, t, translate_name
from core.i18n.texts import LANGS, product_name, translate_warning
from tools.selfcheck import build, samples

CYRILLIC = re.compile(r"[А-Яа-яЁё]")
FOREIGN = [lang for lang in LANGS if lang != "ru"]


@pytest.fixture(scope="module")
def catalogue():
    """Все имена деталей и фурнитуры со всех образцов изделий."""
    names: set[str] = set()
    for _label, params in samples():
        product, _geom = build(params)
        names.update(p.name for p in product.panels)
        names.update(f.name for f in product.fittings)
    return sorted(names)


class TestNamesCoverage:
    def test_образцы_дают_много_имён(self, catalogue):
        """Страховка от «тест зелёный, потому что данных нет»."""
        assert len(catalogue) > 50, f"собрано всего {len(catalogue)} имён"

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_ни_одной_кириллицы(self, catalogue, lang):
        left = [n for n in catalogue if CYRILLIC.search(translate_name(n, lang))]
        assert not left, (
            f"[{lang}] не переведено {len(left)}: " + "; ".join(left[:10]))

    def test_русский_проходит_насквозь(self, catalogue):
        for name in catalogue:
            assert translate_name(name, "ru") == name

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_перевод_не_пустой(self, catalogue, lang):
        for name in catalogue:
            assert translate_name(name, lang).strip()

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_номера_секций_сохраняются(self, catalogue, lang):
        """Номер детали и секции — это адрес детали в изделии.

        Потеряется номер — мастер не поймёт, какую из пяти полок пилит.
        """
        for name in catalogue:
            digits_ru = re.findall(r"\d+", name)
            digits_tr = re.findall(r"\d+", translate_name(name, lang))
            assert sorted(digits_ru) == sorted(digits_tr), name


class TestWarnings:
    # Изделие с заведомыми нарушениями: широкая дверь и длинная полка
    BAD = {
        "product_type": "wardrobe", "width": 2000, "height": 2200,
        "depth": 560, "sections": 1, "shelves_per_section": [3],
    }

    def test_предупреждения_появляются(self):
        from core.models.wardrobe import WardrobeParams, collect_warnings
        warnings = collect_warnings(WardrobeParams(**self.BAD))
        assert warnings, "образец обязан нарушать стандарты"

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_предупреждения_переведены(self, lang):
        from core.models.wardrobe import WardrobeParams, collect_warnings
        for w in collect_warnings(WardrobeParams(**self.BAD)):
            assert not CYRILLIC.search(translate_warning(w, lang)), w

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_числа_в_предупреждениях_целы(self, lang):
        """Совет «нужно от 900мм» без числа бесполезен."""
        from core.models.wardrobe import WardrobeParams, collect_warnings
        for w in collect_warnings(WardrobeParams(**self.BAD)):
            assert (sorted(re.findall(r"\d+", w))
                    == sorted(re.findall(r"\d+", translate_warning(w, lang))))


class TestDictionaryIntegrity:
    """Проверяем СЛОВАРИ, а не только то, что всплыло в образцах.

    Предупреждение про цоколь или про рамочный фасад появляется редко —
    в обычном прогоне его может не быть ни разу. Дыра в переводе
    вылезла бы у клиента, а не у нас.
    """

    def test_у_каждого_предупреждения_все_языки(self):
        from core.i18n.texts import _WARNINGS
        for pattern, translations in _WARNINGS:
            missing = [lang for lang in FOREIGN if not translations.get(lang)]
            assert not missing, f"{pattern.pattern[:50]}: нет {missing}"

    def test_числа_подставляются_во_все_шаблоны(self):
        """Шаблон обязан использовать столько же чисел, сколько ловит."""
        from core.i18n.texts import _WARNINGS
        for pattern, translations in _WARNINGS:
            groups = pattern.groups
            for lang, template in translations.items():
                used = {int(x) for x in re.findall(r"\{(\d+)\}", template)}
                assert used == set(range(1, groups + 1)), (
                    f"[{lang}] {pattern.pattern[:40]}: "
                    f"ловим {groups} чисел, подставляем {sorted(used)}")

    def test_у_каждого_существительного_все_языки(self):
        from core.i18n.names import NOUNS
        for russian, entry in NOUNS.items():
            if not entry:      # служебные записи-заглушки
                continue
            missing = [lang for lang in FOREIGN if not entry.get(lang)]
            assert not missing, f"«{russian}»: нет перевода на {missing}"

    def test_в_переводах_нет_кириллицы(self):
        """Забытая русская буква в узбекском переводе — та же дыра."""
        from core.i18n.names import NOUNS, QUALIFIERS
        from core.i18n.texts import TEXTS
        for table, label in ((NOUNS, "NOUNS"), (QUALIFIERS, "QUALIFIERS"),
                             (TEXTS, "TEXTS")):
            for key, entry in table.items():
                for lang in FOREIGN:
                    value = entry.get(lang)
                    if value and CYRILLIC.search(value):
                        pytest.fail(f"{label}[{key}][{lang}] = {value}")

    def test_у_каждого_ключа_текста_все_языки(self):
        from core.i18n.texts import TEXTS
        for key, entry in TEXTS.items():
            missing = [lang for lang in LANGS if not entry.get(lang)]
            assert not missing, f"«{key}»: нет {missing}"


class TestProductNames:
    @pytest.mark.parametrize("lang", FOREIGN)
    def test_названия_изделий_переведены(self, lang):
        for russian in ("Шкаф распашной 1800x2200x560", "Стеллаж 900x1800x350",
                        "Кухонный шкаф навесной 1200x700x320",
                        "Гардеробная система 2400x2400x600"):
            assert not CYRILLIC.search(product_name(russian, lang)), russian

    def test_габариты_не_теряются(self):
        assert "1800x2200x560" in product_name(
            "Шкаф распашной 1800x2200x560", "zh")


class TestDecorNames:
    """Названия декоров в каталоге — экран, где клиент выбирает цвет."""

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_все_декоры_переведены(self, lang):
        from core.i18n.decor import translate_decor
        from core.models.material import MATERIALS

        left = [
            m.name for m in MATERIALS.values()
            if CYRILLIC.search(translate_decor(m.name, lang))
        ]
        assert not left, f"[{lang}] осталось по-русски: {left[:5]}"

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_торговые_имена_остаются_латиницей(self, lang):
        """Sonoma, Votan, Carrara — по ним мастер ищет лист у поставщика.

        Переведи «сонома» по смыслу — и заказ у поставщика не найдут.
        """
        from core.i18n.decor import translate_decor
        assert "Sonoma" in translate_decor("ЛДСП 16мм Дуб сонома", lang)
        assert "Carrara" in translate_decor(
            "Камень Мрамор белый (каррара)", lang)

    def test_толщина_не_теряется(self):
        """16мм и 19мм — размер, он обязан остаться в любом языке."""
        from core.i18n.decor import translate_decor
        for lang in FOREIGN:
            assert "16mm" in translate_decor("ЛДСП 16мм Белый", lang)
            assert "19mm" in translate_decor("МДФ 19мм Ваниль", lang)

    def test_русский_проходит_насквозь(self):
        from core.i18n.decor import translate_decor
        from core.models.material import MATERIALS
        for m in MATERIALS.values():
            assert translate_decor(m.name, "ru") == m.name

    def test_дашборд_видит_ОРИГИНАЛЫ(self):
        """Админ правит русский каталог: переведи ему названия — и он
        сохранит перевод как имя материала, испортив прайс."""
        client = TestClient(app)
        res = client.get("/api/admin/catalog")
        assert res.status_code == 200
        names = [m["name"] for m in res.json()["materials"]]
        assert any(CYRILLIC.search(n) for n in names), (
            "дашборд обязан показывать исходные русские названия")

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_каталог_витрины_переведён(self, lang):
        client = TestClient(app)
        body = client.get(f"/api/catalog?lang={lang}").json()
        for section in ("materials", "fittings", "accessories"):
            for item in body[section]:
                assert not CYRILLIC.search(item["name"]), (
                    f"[{lang}] {section}: {item['name']}")


class TestLangDetection:
    @pytest.mark.parametrize("value,expected", [
        ("uz", "uz"), ("uz-UZ", "uz"), ("zh-CN", "zh"),
        ("tr-TR,tk;q=0.9", "tr"), ("en-US,en;q=0.9,ru;q=0.8", "en"),
        ("de", "ru"), ("", "ru"), (None, "ru"), ("хлам", "ru"),
    ])
    def test_разбор_заголовка(self, value, expected):
        assert normalize_lang(value) == expected

    def test_неизвестный_ключ_не_роняет(self):
        assert t("нет.такого.ключа", "uz") == "нет.такого.ключа"


class TestApiLanguages:
    PARAMS = {"product_type": "wardrobe", "width": 1800, "height": 2200,
              "depth": 560, "sections": 3}

    @pytest.fixture
    def client(self):
        return TestClient(app)

    @pytest.mark.parametrize("lang", FOREIGN)
    def test_расчёт_отдаёт_перевод(self, client, lang):
        res = client.post(f"/api/product/calculate?lang={lang}",
                          json=self.PARAMS)
        assert res.status_code == 200
        body = res.json()
        assert not CYRILLIC.search(body["product_name"])
        for panel in body["panels"]:
            assert not CYRILLIC.search(panel["name"]), panel["name"]
        for fitting in body["fittings"]:
            assert not CYRILLIC.search(fitting["name"]), fitting["name"]

    def test_язык_из_заголовка_браузера(self, client):
        res = client.post("/api/product/calculate", json=self.PARAMS,
                          headers={"Accept-Language": "uz-UZ,uz;q=0.9"})
        assert not CYRILLIC.search(res.json()["product_name"])

    def test_параметр_главнее_заголовка(self, client):
        """Клиент переключил язык на сайте — язык системы не важен."""
        res = client.post("/api/product/calculate?lang=en", json=self.PARAMS,
                          headers={"Accept-Language": "ru"})
        assert res.json()["product_name"].startswith("Hinged")

    def test_русский_остаётся_русским(self, client):
        res = client.post("/api/product/calculate?lang=ru", json=self.PARAMS)
        assert res.json()["product_name"] == "Шкаф распашной 1800x2200x560"

    @pytest.mark.parametrize("lang", LANGS)
    def test_pdf_генерится_на_любом_языке(self, client, lang):
        """Китайский особенно: там другой шрифт, латиница не подойдёт."""
        res = client.post(f"/api/product/pdf?lang={lang}", json=self.PARAMS)
        assert res.status_code == 200
        assert res.content[:4] == b"%PDF"
        assert len(res.content) > 5000


class TestFonts:
    @pytest.mark.parametrize("lang", LANGS)
    def test_шрифт_находится(self, lang):
        from core.pdf.fonts import fonts_for
        regular, bold = fonts_for(lang)
        assert regular and bold

    def test_у_китайского_свой_шрифт(self):
        from core.pdf.fonts import fonts_for
        assert fonts_for("zh")[0] != fonts_for("ru")[0]
