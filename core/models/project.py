"""Сохранённый проект клиента — то, из чего родится заказ.

ЗАЧЕМ ЭТО ЕСТЬ. Конструктор задуман витриной маркетплейса: клиент
рисует мебель, потом публикует заказ, мастера смотрят проект и делают
ставки. Пока проект живёт только в памяти вкладки, ничего этого нет:
обновил страницу — час работы пропал, и предъявить мастеру нечего.

ЧТО ТАКОЕ СЦЕНА. Это всё состояние конструктора: изделие (или два ряда
гарнитура), комната, положение мебели, внешний вид, техника, окна.
Ядро в неё НЕ заглядывает — геометрию и раскрой считает
`/api/product/calculate` по параметрам изделия, а сцена нужна, чтобы
клиент вернулся ровно к тому виду, который оставил. Поэтому здесь она
хранится как есть, без разбора по полям: иначе каждое новое поле
интерфейса пришлось бы дублировать в Python и держать синхронным.

ПОЧЕМУ ВЕРСИЯ ОБЯЗАТЕЛЬНА. Конструктор развивается: за месяц вышло
31 редакция. Проект, сохранённый сегодня, обязан открыться и через год,
иначе клиент теряет работу, а площадка — доверие. Версия позволяет
дописать миграцию, а не выбросить старые проекты.
"""

from datetime import datetime, timezone

from pydantic import BaseModel, Field, field_validator

# Текущая версия формата сцены. Поднимать при НЕСОВМЕСТИМОМ изменении
# состояния конструктора (переименовали поле, изменили смысл).
# Добавление нового поля версию не меняет: старая сцена откроется,
# в новом поле окажется значение по умолчанию.
SCENE_VERSION = 1


def _now() -> str:
    """Время в UTC строкой ISO — сортируется как текст, читается глазом."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class SavedProject(BaseModel):
    """Проект в хранилище площадки.

    Поля продублированы наружу (`product_type`, `price`) сознательно:
    лента заказов для мастеров и список «Мои проекты» обязаны рисоваться
    без пересчёта геометрии каждого проекта — это десятки расчётов на
    один экран.
    """

    id: str
    name: str = "Мой проект"
    # Владелец. Пока авторизации нет — анонимный id браузера; когда
    # появятся пользователи площадки, сюда встанет users.id
    owner: str = ""
    # Тип изделия КЛЮЧОМ («wardrobe», «kitchen_set»), а не словом.
    # Это принципиально: по ключу подпись собирается на языке того, кто
    # СМОТРИТ. Храни мы «Шкаф» строкой — китайский заказ приехал бы к
    # узбекскому мастеру по-русски, и понадобился бы переводчик
    product_type: str = ""
    # Габариты для подписи в ленте заказов. От языка не зависят:
    # 1800x2200x560 читается одинаково в Ташкенте и в Гуанчжоу
    width: int = 0
    height: int = 0
    depth: int = 0
    # Цена-ориентир на момент сохранения (сум). Не пересчитывается:
    # прайс каталога меняется, а в списке нужна просто подпись
    price: int = 0
    # Полное состояние конструктора. Ключ version обязателен
    scene: dict = Field(default_factory=dict)
    # Картинка для карточки заказа (см. /api/projects/{id}/preview)
    preview_url: str | None = None
    created_at: str = Field(default_factory=_now)
    updated_at: str = Field(default_factory=_now)

    @field_validator("scene")
    @classmethod
    def _scene_has_version(cls, v: dict) -> dict:
        """Сцена без версии — та, что не откроется после обновления.

        Лучше отказать на входе, чем годами хранить проекты, про которые
        неизвестно, по каким правилам их читать.
        """
        if not isinstance(v, dict) or "version" not in v:
            raise ValueError("Сцена должна содержать поле version")
        version = v["version"]
        if not isinstance(version, int) or version < 1:
            raise ValueError("Неверная версия сцены")
        if version > SCENE_VERSION:
            raise ValueError(
                f"Проект сохранён более новой версией конструктора "
                f"(v{version}, здесь v{SCENE_VERSION}). Обновите страницу")
        return v


class ProjectCard(BaseModel):
    """Строка списка проектов и карточка заказа в ленте мастеров.

    Сцена сюда не входит: она весит килобайты (техника, окна, все
    секции), а для списка из двадцати проектов не нужна.

    ДВА НАЗВАНИЯ, и это не дублирование:
    - `title` — собран из типа и габаритов НА ЯЗЫКЕ СМОТРЯЩЕГО.
      Китаец сохранил «衣柜 для мамы» — узбекский мастер увидит
      «Ochiladigan shkaf 1800x2200x560» и поймёт, за что берётся;
    - `name` — как проект назвал сам клиент. Свободный текст, машинно
      не переводится, поэтому он вторичен и никогда не заменяет `title`
      в ленте заказов.
    """

    id: str
    name: str
    # Подпись на языке запроса — главная в ленте заказов
    title: str = ""
    product_type: str = ""
    width: int = 0
    height: int = 0
    depth: int = 0
    price: int = 0
    preview_url: str | None = None
    created_at: str = ""
    updated_at: str = ""


def card_title(project: SavedProject, lang: str = "ru") -> str:
    """Подпись изделия на языке смотрящего: «Шкаф распашной 1800x2200x560».

    Собирается из КЛЮЧА типа и цифр, поэтому один и тот же проект
    читается на пяти языках без единого запроса к переводчику.
    """
    from core.i18n import t

    name = t(f"type.{project.product_type}", lang) if project.product_type else ""
    if name.startswith("type."):        # неизвестный тип — не выдумываем
        name = project.product_type
    dims = ""
    if project.width and project.height:
        dims = f"{project.width}x{project.height}"
        if project.depth:
            dims += f"x{project.depth}"
    return f"{name} {dims}".strip() or project.name


def card_of(project: SavedProject, lang: str = "ru") -> ProjectCard:
    return ProjectCard(
        id=project.id, name=project.name,
        title=card_title(project, lang),
        product_type=project.product_type,
        width=project.width, height=project.height, depth=project.depth,
        price=project.price, preview_url=project.preview_url,
        created_at=project.created_at, updated_at=project.updated_at,
    )


def migrate_scene(scene: dict) -> dict:
    """Привести сцену старого формата к текущему.

    Пока миграций нет — версия одна. Функция существует заранее и
    вызывается на каждой загрузке, чтобы в день первой несовместимой
    правки не пришлось искать все места чтения проектов.
    """
    version = int(scene.get("version", 1))
    # Будущие миграции пишутся лестницей:
    # if version < 2: scene = _v1_to_v2(scene); version = 2
    if version != SCENE_VERSION:
        scene = {**scene, "version": SCENE_VERSION}
    return scene


def touch(project: SavedProject) -> SavedProject:
    """Обновить отметку времени при сохранении."""
    return project.model_copy(update={"updated_at": _now()})
