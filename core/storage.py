"""Файловое хранилище каталога (материалы, фурнитура, наполнение).

ПОЧЕМУ файл, а не БД: каталог — это сотни строк, которые правит один
администратор. JSON рядом с проектом читается мгновенно, руками
редактируется, копируется в бэкап одной командой и не тянет за собой
сервер БД. Когда поставщиков станет несколько и понадобятся права
доступа — тот же интерфейс (read_catalog/write_catalog) подменяется
на SQL, остальной код не меняется.

Правило: код содержит ЗАВОДСКОЙ каталог (BUILTIN_*), файл — то, что
администратор изменил. Файл главнее: удалил декор — он не воскреснет
при следующем запуске.
"""

import json
import shutil
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CATALOG_FILE = DATA_DIR / "catalog.json"
# Сюда падают фото декоров от поставщика (раздаются как /static/...)
TEXTURE_DIR = DATA_DIR / "textures"
# Портфолио исполнителей: у каждого своя папка по id пользователя
PORTFOLIO_DIR = DATA_DIR / "portfolio"

# Сколько работ помещается в портфолио одного исполнителя.
# Двенадцать — это уже разговор о мастере, а не о случайной удаче;
# больше на витрину всё равно не попадёт, а диск домашнего сервера
# не резиновый
PORTFOLIO_MAX = 12
# Предел на один снимок. Фотография кухни с телефона весит 3–6 МБ;
# восемь даёт запас и одновременно закрывает попытку залить фильм
PORTFOLIO_MAX_BYTES = 8 * 1024 * 1024


def _ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    TEXTURE_DIR.mkdir(parents=True, exist_ok=True)
    PORTFOLIO_DIR.mkdir(parents=True, exist_ok=True)


def read_catalog() -> dict:
    """Весь каталог из файла. Пусто — значит ещё не правили."""
    if not CATALOG_FILE.exists():
        return {}
    try:
        return json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        # Битый файл не должен уронить сервер: откатываемся на заводской
        # каталог, а испорченный отправляем в .bak для разбора
        if CATALOG_FILE.exists():
            shutil.copy2(CATALOG_FILE, CATALOG_FILE.with_suffix(".bak"))
        return {}


def write_section(name: str, items: list[dict] | dict) -> None:
    """Перезаписать один раздел каталога, не тронув остальные.

    Разделы каталога — списки позиций, настройки цеха — один объект.
    Формат сохраняем как есть, читатель знает, чего ждёт.
    """
    _ensure_dirs()
    data = read_catalog()
    data[name] = items
    # Пишем через временный файл: обрыв записи не оставит битый каталог
    tmp = CATALOG_FILE.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CATALOG_FILE)


def save_texture(material_id: str, ext: str, raw: bytes) -> str:
    """Сохранить фото декора и вернуть URL для фронта.

    Имя файла = id материала: один декор — одно фото, повторная
    загрузка заменяет старое и не плодит мусор.
    """
    _ensure_dirs()
    safe_ext = ext.lower().lstrip(".")
    if safe_ext not in ("jpg", "jpeg", "png", "webp"):
        raise ValueError("Фото декора: только jpg, png или webp")
    # Старое фото в другом формате удаляем — иначе останется висеть
    for old in TEXTURE_DIR.glob(f"{material_id}.*"):
        old.unlink()
    (TEXTURE_DIR / f"{material_id}.{safe_ext}").write_bytes(raw)
    return f"/static/textures/{material_id}.{safe_ext}"


def delete_texture(material_id: str) -> None:
    """Убрать фото декора (материал остаётся, вернётся базовый цвет)."""
    if not TEXTURE_DIR.exists():
        return
    for old in TEXTURE_DIR.glob(f"{material_id}.*"):
        old.unlink()


# ---------------------------------------------------------------
# Портфолио исполнителей
# ---------------------------------------------------------------
#
# ПОЧЕМУ ФАЙЛЫ, А НЕ БАЙТЫ В БАЗЕ. Фото работ — это гигабайты, которые
# читаются часто и меняются редко. В базе они раздули бы каждый бэкап и
# каждый запрос; на диске их отдаёт статика, а база хранит только
# ссылки. Папка `data/portfolio` бэкапится вместе с проектами клиентов
# (см. DEPLOY.md): потерять работы мастера — значит обнулить его
# репутацию, которую он зарабатывал годом.

def save_portfolio_shot(user_id: int, ext: str, raw: bytes) -> str:
    """Сохранить одну работу исполнителя и вернуть URL.

    Имя файла случайное, а не «фото1.jpg»: два мастера легко зальют
    файлы с одинаковым именем, и второй затрёт первого.
    """
    import secrets

    safe_ext = ext.lower().lstrip(".")
    if safe_ext == "jpeg":
        safe_ext = "jpg"
    if safe_ext not in ("jpg", "png", "webp"):
        raise ValueError("Фото работы: только jpg, png или webp")
    if len(raw) > PORTFOLIO_MAX_BYTES:
        raise ValueError("Фото тяжелее 8 МБ — уменьшите размер")

    _ensure_dirs()
    folder = PORTFOLIO_DIR / str(user_id)
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(8)}.{safe_ext}"
    (folder / name).write_bytes(raw)
    return f"/static/portfolio/{user_id}/{name}"


def delete_portfolio_shot(user_id: int, url: str) -> None:
    """Убрать работу из портфолио.

    ⚠️ Проверяем, что файл лежит В ПАПКЕ ЭТОГО пользователя. Без этой
    проверки строка вида `../../catalog.json` в запросе удалила бы
    чужой файл — классическая дыра обхода пути.
    """
    name = Path(url).name
    if not name or name in (".", ".."):
        return
    target = (PORTFOLIO_DIR / str(user_id) / name).resolve()
    root = (PORTFOLIO_DIR / str(user_id)).resolve()
    if root not in target.parents:
        return
    if target.is_file():
        target.unlink()
