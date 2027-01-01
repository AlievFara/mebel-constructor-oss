"""Хранилище проектов клиентов.

ПОЧЕМУ ФАЙЛЫ, А НЕ БД. Ровно та же причина, что у каталога
(`core/storage.py`): пока платформы вокруг нет, поднимать PostgreSQL
ради двух эндпоинтов — лишний сервер в схеме. Каждый проект — свой
файл, поэтому один битый проект не роняет остальные (в отличие от
общего JSON) и бэкап делается копированием папки.

КОГДА ПРИДЁТ БД. По концепции проекты живут в таблице `projects`
(`user_id`, `scene_data JSONB`, `preview_url`). Тогда подменяются
только четыре функции этого модуля — `save`, `load`, `list_for`,
`remove`. API и фронт не меняются: они уже работают с `SavedProject`,
а не с файлами.

ВЛАДЕЛЕЦ. Авторизации ещё нет, поэтому владелец — анонимный id
браузера (фронт хранит его в localStorage и присылает заголовком).
Это не защита, а разделение: чтобы клиент видел свои проекты, а не
все проекты площадки. Когда появится JWT, `owner` станет `users.id`,
и проверка станет настоящей.
"""

import json
import re
import uuid
from pathlib import Path

from core.models.project import (
    ProjectCard,
    SavedProject,
    card_of,
    migrate_scene,
    touch,
)
from core.storage import DATA_DIR

PROJECT_DIR = DATA_DIR / "projects"

# Сколько проектов держим на одного владельца. Ограничение защищает
# диск от скрипта, который в цикле сохраняет пустые сцены
MAX_PER_OWNER = 200


def _safe_id(project_id: str) -> str:
    """Проверка id перед склейкой с путём.

    Без неё `id = "../../catalog"` дал бы запись мимо папки проектов —
    классический path traversal. id мы генерируем сами (uuid4 hex),
    поэтому всё, что не подходит под шаблон, — попытка обойти правила.
    """
    if not re.fullmatch(r"[a-z0-9]{8,64}", project_id):
        raise ValueError("Неверный id проекта")
    return project_id


def new_id() -> str:
    return uuid.uuid4().hex


def _path(project_id: str) -> Path:
    return PROJECT_DIR / f"{_safe_id(project_id)}.json"


def save(project: SavedProject) -> SavedProject:
    """Записать проект. Файл — через временный, как в каталоге."""
    PROJECT_DIR.mkdir(parents=True, exist_ok=True)
    project = touch(project)
    path = _path(project.id)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(project.model_dump(), ensure_ascii=False, indent=2),
        encoding="utf-8")
    tmp.replace(path)
    return project


def load(project_id: str) -> SavedProject | None:
    """Прочитать проект. Битый или чужого формата — None, не исключение.

    Один сломанный файл не должен ронять список проектов клиента.
    """
    path = _path(project_id)
    if not path.exists():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        project = SavedProject(**raw)
    except Exception:      # noqa: BLE001 — битый файл просто не читается
        return None
    # Сцена старого формата поднимается до текущего при каждом чтении
    return project.model_copy(update={"scene": migrate_scene(project.scene)})


def list_for(owner: str, lang: str = "ru") -> list[ProjectCard]:
    """Проекты владельца, новые сверху.

    `lang` — язык СМОТРЯЩЕГО, а не автора. Один и тот же проект
    показывается китайцу по-китайски, а мастеру в Ташкенте по-узбекски.
    """
    if not PROJECT_DIR.exists():
        return []
    cards: list[ProjectCard] = []
    for path in PROJECT_DIR.glob("*.json"):
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception:      # noqa: BLE001
            continue
        if raw.get("owner", "") != owner:
            continue
        try:
            cards.append(card_of(SavedProject(**raw), lang))
        except Exception:      # noqa: BLE001
            continue
    cards.sort(key=lambda c: c.updated_at, reverse=True)
    return cards


def list_all(lang: str = "ru", limit: int = 200) -> list[ProjectCard]:
    """Все опубликованные проекты — прообраз ленты заказов для мастеров.

    Владелец здесь не фильтруется: мастер смотрит чужие проекты, в этом
    и смысл биржи. Личных данных в карточке нет — тип, габариты, цена.
    """
    if not PROJECT_DIR.exists():
        return []
    cards: list[ProjectCard] = []
    for path in PROJECT_DIR.glob("*.json"):
        try:
            cards.append(card_of(
                SavedProject(**json.loads(path.read_text(encoding="utf-8"))),
                lang))
        except Exception:      # noqa: BLE001
            continue
    cards.sort(key=lambda c: c.updated_at, reverse=True)
    return cards[:limit]


def count_for(owner: str) -> int:
    return len(list_for(owner))


def change_owner(old_owner: str, new_owner: str) -> int:
    """Передать все проекты одного владельца другому.

    Нужно при входе: человек рисовал гостем, вошёл — работа переезжает
    к его учётной записи. Возвращает, сколько проектов переехало.
    """
    if not old_owner or old_owner == new_owner or not PROJECT_DIR.exists():
        return 0
    moved = 0
    for path in PROJECT_DIR.glob("*.json"):
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except Exception:      # noqa: BLE001
            continue
        if raw.get("owner", "") != old_owner:
            continue
        project = SavedProject(**raw)
        save(project.model_copy(update={"owner": new_owner}))
        moved += 1
    return moved


def remove(project_id: str) -> bool:
    path = _path(project_id)
    if not path.exists():
        return False
    path.unlink()
    return True
