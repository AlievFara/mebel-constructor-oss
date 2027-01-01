"""Каталог наполнения секций (внутренняя фурнитура).

Это то, что ставится ВНУТРЬ секции и попадает в смету отдельной
строкой: сушилка для посуды, карго, брючница, корзины и т.д.

Каждое наполнение привязано к типам мебели и требует секции
подходящей ширины — конструктор не даст поставить сушилку в
секцию 200мм. Прообраз таблицы БД для админ-панели.

Размеры и назначение сверены с практикой мебельных производств:
- сушилка для посуды ставится в НАВЕСНОЙ шкаф над мойкой,
  двухуровневая (верх — тарелки, низ — чашки), с поддоном;
- карго/бутылочница — узкий напольный модуль 150-300мм;
- брючница выдвижная — 664x420x140мм, нужна секция от 450мм;
- корзины сетчатые — 400x400мм, для белья и трикотажа;
- секция под длинную одежду — от 1400мм высоты, под короткую — от 900.
"""

from typing import Literal

from pydantic import BaseModel

from core.storage import read_catalog, write_section

# Куда ставится наполнение внутри секции.
# ПРАВИЛО: подсветка крепится ТОЛЬКО к горизонтальной доске
# (крыша секции или полка) — светит вниз. Её нельзя вешать
# на сушилку, корзину или другую фурнитуру.
Zone = Literal[
    "under_top",  # под крышу/полку, светит вниз (LED-подсветка)
    "shelf",      # на месте полки (сушилка, обувница)
    "drawer",     # внутрь ящика (лоток для приборов, разделитель)
    "pullout",    # отдельный выдвижной механизм (карго, брючница)
    "door",       # на дверце (рейлинг, крючки)
]


class Accessory(BaseModel):
    """Единица наполнения секции (прообраз строки таблицы БД)."""

    id: str
    name: str
    hint: str                    # для подсказки в интерфейсе
    icon: str                    # эмодзи для карточки
    zone: Zone
    price: int                   # сум за штуку
    unit: str = "шт"
    # Для каких типов мебели доступно
    product_types: list[str]
    # Требования к секции, мм
    min_width: int = 200
    max_width: int = 2700
    min_height: int = 0          # минимальная внутренняя высота секции
    # Занимает ли собой ящик (тогда ящик в секции обязателен)
    needs_drawer: bool = False
    # Высота установки ОТ ПОЛА, мм (эргономика). 0 = по месту в
    # свободной зоне. Брюки не вешают на дно, обувь не ставят
    # на уровень лица — у каждого элемента своя правильная высота.
    mount_y: int = 0
    # Высота, которую элемент занимает по вертикали, мм
    height: int = 200


# Заводское наполнение. Правится через дашборд (цены поставщика,
# новые позиции), файл главнее.
BUILTIN_ACCESSORIES: list[Accessory] = [
        # --- КУХНЯ: навесные шкафы ---
        Accessory(
            id="dish_rack", name="Сушилка для посуды",
            height=300,
            hint="Два уровня с поддоном: тарелки сверху, чашки снизу. "
                 "Ставится в навесной шкаф над мойкой",
            icon="🍽", zone="shelf", price=350_000,
            product_types=["kitchen_wall"],
            min_width=400, max_width=900,
        ),
        Accessory(
            id="lift_up", name="Подъёмный механизм",
            hint="Фасад поднимается вверх, а не открывается вбок — "
                 "удобно над рабочей зоной",
            icon="⬆", zone="door", price=320_000,
            product_types=["kitchen_wall"],
            min_width=400, max_width=1000,
        ),
        Accessory(
            id="railing", name="Рейлинг с крючками",
            hint="Трубка под шкафом для половников и полотенец",
            icon="🪝", zone="door", price=90_000,
            product_types=["kitchen_wall"],
            min_width=300,
        ),
        # --- КУХНЯ: напольные шкафы ---
        Accessory(
            id="cutlery_tray", name="Лоток для приборов",
            hint="Разделители в верхний ящик: ложки, вилки, ножи",
            icon="🍴", zone="drawer", price=120_000,
            product_types=["kitchen_base"],
            min_width=300, max_width=800, needs_drawer=True,
        ),
        Accessory(
            id="bottle_cargo", name="Бутылочница (карго)",
            hint="Узкий выкатной модуль для бутылок и масла, "
                 "два-три уровня",
            icon="🍾", zone="pullout", price=450_000,
            product_types=["kitchen_base"],
            min_width=150, max_width=400,
        ),
        Accessory(
            id="pull_basket", name="Выдвижная корзина",
            hint="Сетчатая корзина на направляющих, до 60кг: "
                 "кастрюли, крупы",
            icon="🧺", zone="pullout", price=280_000,
            product_types=["kitchen_base"],
            min_width=300, max_width=900,
        ),
        Accessory(
            id="waste_bin", name="Ведро для мусора",
            hint="Выкатное ведро на дверце, обычно под мойкой",
            icon="🗑", zone="pullout", price=250_000,
            product_types=["kitchen_base"],
            min_width=300, max_width=600,
        ),
        Accessory(
            id="corner_carousel", name="Угловая карусель",
            hint="Вращающиеся полки — достаёт из слепого угла",
            icon="🔄", zone="shelf", price=900_000,
            product_types=["kitchen_base"],
            min_width=400, max_width=1000,
        ),
        Accessory(
            id="sink_organizer", name="Органайзер под мойку",
            hint="Полка вокруг сифона для бытовой химии",
            icon="🧴", zone="shelf", price=180_000,
            product_types=["kitchen_base"],
            min_width=400, max_width=900,
        ),
        # --- СПАЛЬНЯ: шкаф ---
        Accessory(
            id="trouser_rack", name="Брючница",
            mount_y=850, height=140,
            hint="Выдвижные штанги для брюк без складок "
                 "(нужна секция от 450мм)",
            icon="👖", zone="pullout", price=400_000,
            product_types=["wardrobe", "wardrobe_system"],
            min_width=450, max_width=1000, min_height=400,
        ),
        Accessory(
            id="tie_rack", name="Галстучница",
            mount_y=1200, height=100,
            hint="Выдвижная планка для галстуков и ремней",
            icon="👔", zone="pullout", price=180_000,
            product_types=["wardrobe", "wardrobe_system"],
            min_width=300, max_width=700,
        ),
        Accessory(
            id="linen_basket", name="Корзина для белья",
            mount_y=100, height=400,
            hint="Сетчатая выкатная корзина 400x400 для трикотажа",
            icon="🧦", zone="pullout", price=300_000,
            product_types=["wardrobe", "wardrobe_system", "dresser"],
            min_width=400, max_width=900,
        ),
        Accessory(
            id="shoe_rack", name="Обувница",
            mount_y=150, height=650,
            hint="Наклонные полки для обуви",
            icon="👟", zone="shelf", price=350_000,
            product_types=["wardrobe", "wardrobe_system", "shelving"],
            min_width=400, max_width=1200,
        ),
        Accessory(
            id="pantograph", name="Пантограф (лифт)",
            mount_y=1900, height=120,
            hint="Штанга опускается вниз — достаёт одежду "
                 "с верхней антресоли",
            icon="🎣", zone="pullout", price=550_000,
            product_types=["wardrobe", "wardrobe_system"],
            min_width=450, max_width=1200, min_height=600,
        ),
        # --- ОБЩЕЕ: тумбы, трюмо, комоды ---
        Accessory(
            id="drawer_divider", name="Разделитель ящика",
            hint="Перегородки внутри ящика: мелочи не перемешиваются",
            icon="📦", zone="drawer", price=80_000,
            product_types=["dresser", "trumo", "wardrobe", "kitchen_base"],
            min_width=300, needs_drawer=True,
        ),
        Accessory(
            id="mirror_light", name="Подсветка зеркала",
            hint="Светильник над зеркалом: свет падает на лицо, "
                 "а не в затылок. Крепится к доске над зеркалом",
            icon="🔆", zone="under_top", price=220_000,
            product_types=["trumo"],
            min_width=300,
        ),
        Accessory(
            id="glass_shelf", name="Стеклянная полка",
            hint="Полка из закалённого стекла 8мм — лёгкий вид, "
                 "витринный эффект",
            icon="🪟", zone="shelf", price=190_000, height=20,
            product_types=["shelving", "wardrobe", "wardrobe_system", "trumo",
                           "kitchen_wall"],
            min_width=300, max_width=1000,
        ),
        Accessory(
            id="led_shelf", name="Подсветка (LED)",
            hint="Лента крепится под крышу или полку и светит вниз. "
                 "С датчиком движения",
            icon="💡", zone="under_top", price=150_000,
            product_types=["wardrobe", "wardrobe_system", "shelving", "trumo",
                           "kitchen_wall"],
            min_width=300,
        ),
]

ACCESSORIES: dict[str, Accessory] = {}


def _apply(items: list[Accessory]) -> None:
    ACCESSORIES.clear()
    ACCESSORIES.update({a.id: a for a in items})


def reload_accessories() -> None:
    raw = read_catalog().get("accessories")
    if raw is None:
        _apply(BUILTIN_ACCESSORIES)
        return
    _apply([Accessory(**a) for a in raw])


def save_accessories() -> None:
    write_section("accessories", [a.model_dump() for a in ACCESSORIES.values()])


def sync_accessories() -> int:
    """Добрать заводское наполнение, которого нет в каталоге."""
    added = 0
    for a in BUILTIN_ACCESSORIES:
        if a.id not in ACCESSORIES:
            ACCESSORIES[a.id] = a
            added += 1
    if added:
        save_accessories()
    return added


def reset_accessories() -> None:
    _apply(BUILTIN_ACCESSORIES)
    save_accessories()


reload_accessories()


def get_accessory(accessory_id: str) -> Accessory:
    """Наполнение по id с понятной ошибкой."""
    if accessory_id not in ACCESSORIES:
        raise ValueError(f"Наполнение '{accessory_id}' не найдено в каталоге")
    return ACCESSORIES[accessory_id]


def accessories_for(
    product_type: str, section_width: int, section_height: int = 9999,
    has_drawer: bool = False,
) -> list[Accessory]:
    """Что можно поставить в эту секцию: фильтр по типу и размерам."""
    return [
        a for a in ACCESSORIES.values()
        if product_type in a.product_types
        and a.min_width <= section_width <= a.max_width
        and section_height >= a.min_height
        and (has_drawer or not a.needs_drawer)
    ]
