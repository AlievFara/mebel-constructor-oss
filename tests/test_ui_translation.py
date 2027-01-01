"""Сторож переводов интерфейса.

ЗАЧЕМ. Словарь можно наполнить один раз, а потом добавить кнопку и
забыть про перевод — экран станет наполовину русским, и заметит это
клиент, а не мы. Тест читает исходники фронта и падает, если:
  - в словаре у строки нет какого-то из пяти языков;
  - в компоненте появилась подпись, не обёрнутая в t();
  - в переводе (кроме русского) осталась кириллица.

ЧТО НЕ ПРОВЕРЯЕТСЯ и почему. Дашборд администратора (`AdminPanel.tsx`)
— внутренний инструмент площадки, он живёт по-русски осознанно.
Строки-ключи и префиксы каталога («ЛДСП 16мм ») — не подписи, а данные.
"""

import re
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parent.parent / "web" / "src"
# Два словаря: конструктора и сайта. Второй подмешивается в первый на
# старте приложения (site/i18n.ts), поэтому для проверок читаем оба
DICT_FILES = [WEB / "i18n" / "dict.ts", WEB / "site" / "i18n.ts"]

LANGS = ("uz", "tr", "en", "zh")
CYRILLIC = re.compile(r"[А-Яа-яЁё]")

# Файлы, которые клиент видит своими глазами: конструктор и сайт
CLIENT_FILES = [
    "App.tsx",
    "components/ParamsPanel.tsx",
    "components/Scene.tsx",
    "components/ProjectsBar.tsx",
    "site/SiteApp.tsx",
    "site/components/SiteHeader.tsx",
    "site/components/ConstructorBanner.tsx",
    "site/components/RatingColumn.tsx",
    "site/components/PerformersColumn.tsx",
    "site/components/PlaceDialog.tsx",
    "site/components/LoginDialog.tsx",
    "site/components/ChatPanel.tsx",
    "site/components/AdRow.tsx",
]

# Строки, которым перевод не нужен: это данные и служебные ключи,
# а не подписи на экране
NOT_LABELS = {
    # Префиксы названий декоров: режутся из строки каталога
    # («ЛДСП 16мм Дуб сонома» -> «Дуб сонома»), а не показываются
    "ЛДСП 16мм ", "ЛДСП 16мм", "МДФ ", "МДФ", "МДФ 19мм ", "МДФ 19мм",
    "секция:номер",
    "Размеры",         # идентификатор открытой группы аккордеона
}


def strip_t_calls(src: str) -> str:
    """Вырезать вызовы t(...) вместе с содержимым.

    Простой регуляркой не обойтись: внутри бывают тернарники и вложенные
    скобки — `t(a ? "Один" : f("Два"))`. Считаем скобки вручную.
    """
    out: list[str] = []
    i = 0
    while i < len(src):
        m = re.compile(r"(?<![\w.])(?:t2?|translate)\(").search(src, i)
        if not m:
            out.append(src[i:])
            break
        out.append(src[i:m.start()])
        depth, j = 1, m.end()
        while j < len(src) and depth:
            depth += {"(": 1, ")": -1}.get(src[j], 0)
            j += 1
        i = j
    return "".join(out)


@pytest.fixture(scope="module")
def dictionary() -> dict[str, dict[str, str]]:
    """Разбор словарей без запуска ноды: нам нужны ключи и языки."""
    entries: dict[str, dict[str, str]] = {}
    for path in DICT_FILES:
        src = path.read_text(encoding="utf-8")
        # "Ключ": { uz: "...", tr: "...", en: "...", zh: "..." }
        for m in re.finditer(r'^\s*"((?:[^"\\]|\\.)+)":\s*\{(.*?)\},?\s*$',
                             src, re.M | re.S):
            key, body = m.group(1), m.group(2)
            langs = dict(re.findall(r'(\w{2}):\s*"((?:[^"\\]|\\.)*)"', body))
            entries[key] = langs
    return entries


class TestDictionary:
    def test_словарь_не_пустой(self, dictionary):
        assert len(dictionary) > 200, f"строк всего {len(dictionary)}"

    @pytest.mark.parametrize("lang", LANGS)
    def test_у_каждой_строки_есть_язык(self, dictionary, lang):
        missing = [k for k, v in dictionary.items() if not v.get(lang)]
        assert not missing, (
            f"[{lang}] нет перевода у {len(missing)}: {missing[:8]}")

    @pytest.mark.parametrize("lang", LANGS)
    def test_в_переводе_нет_кириллицы(self, dictionary, lang):
        """Забытая русская строка в узбекском — та же дыра, что и пустая."""
        bad = [k for k, v in dictionary.items()
               if v.get(lang) and CYRILLIC.search(v[lang])]
        assert not bad, f"[{lang}] осталась кириллица: {bad[:8]}"

    def test_переводы_не_повторяют_русский(self, dictionary):
        """Перевод, равный ключу, — признак копипасты вместо перевода."""
        same = [k for k, v in dictionary.items()
                if any(v.get(l) == k for l in LANGS)]
        assert not same, f"перевод совпал с русским: {same[:8]}"


class TestNoBareLabels:
    """В клиентских экранах не должно остаться подписей без t()."""

    @pytest.mark.parametrize("name", CLIENT_FILES)
    def test_все_подписи_обёрнуты(self, name, dictionary):
        src = (WEB / name).read_text(encoding="utf-8")
        src = re.sub(r"^\s*//.*$", "", src, flags=re.M)
        src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
        # Вырезаем ВЫЗОВЫ t(...) целиком, вместе с тернарниками внутри:
        # `t(saving ? "Сохранение..." : "Сохранить")` — это перевод,
        # хоть строка и не стоит сразу за скобкой
        src = strip_t_calls(src)
        # Две осознанные исключения, оба задокументированы в коде:
        #  - <Group title="Габариты"> — русский ключ, перевод внутри
        #    компонента (иначе при смене языка схлопнется аккордеон);
        #  - APPLIANCE_LABELS и ROLE_LABEL — карты значений, переводятся
        #    в месте показа: `t(ROLE_LABEL[user.role])`
        src = re.sub(r'<Group\s+title="[^"]*"', "<Group", src)
        src = re.sub(r"(APPLIANCE_LABELS|ROLE_LABEL)[^;]*?\};", "", src,
                     flags=re.S)

        bare = {
            s.strip() for s in re.findall(r'"([^"\n]*[А-Яа-яЁё][^"\n]*)"', src)
        }
        bare |= {
            s.strip()
            for s in re.findall(r">\s*([А-ЯЁа-яё][^<>{}\n]*)\s*<", src)
        }
        bare -= NOT_LABELS
        assert not bare, f"{name}: без перевода {sorted(bare)[:10]}"

    @pytest.mark.parametrize("name", CLIENT_FILES)
    def test_каждая_обёрнутая_строка_есть_в_словаре(self, name, dictionary):
        """t("Текст") без записи в словаре покажет русский всем языкам."""
        src = (WEB / name).read_text(encoding="utf-8")
        used = set(re.findall(r'(?<![\w.])(?:t2?|translate)\("((?:[^"\\]|\\.)+)"\)', src))
        unknown = sorted(u for u in used if u not in dictionary)
        assert not unknown, f"{name}: нет в словаре {unknown[:10]}"


class TestLanguageSource:
    """Язык задаёт САЙТ, у конструктора своей кнопки нет."""

    def test_переключатель_не_смонтирован(self):
        app = (WEB / "App.tsx").read_text(encoding="utf-8")
        assert "<LangSwitcher" not in app, (
            "в конструкторе не должно быть своей кнопки языка: "
            "её задача — у оболочки сайта")

    def test_конструктор_слушает_сайт(self):
        app = (WEB / "App.tsx").read_text(encoding="utf-8")
        assert "listenHostLang" in app, (
            "конструктор обязан принимать язык от сайта")

    def test_язык_берётся_из_адреса_и_браузера(self):
        i18n = (WEB / "i18n" / "index.ts").read_text(encoding="utf-8")
        assert "navigator.language" in i18n, "нет запасного языка браузера"
        assert 'get("lang")' in i18n, "нет чтения ?lang= из адреса"

    def test_язык_уходит_в_api(self):
        api = (WEB / "api.ts").read_text(encoding="utf-8")
        for endpoint in ("calculate", "pdf", "projects"):
            assert "lang=" in api, f"{endpoint}: язык не передаётся"
