"""Производственные параметры цеха — то, чем один цех отличается
от другого при одинаковой мебели.

ЗАЧЕМ: зазор двери 2мм или 3мм, свес столешницы 20 или 30, высота
навесных 1450 или 1500 — это НЕ прихоть программиста, а настройка
конкретного производства. Раньше такие числа были зашиты в код, и
поменять их мог только разработчик. Теперь их правит технолог в
дашборде, а ядро подхватывает сразу.

Как это работает: значения хранятся в data/catalog.json и при
загрузке ПРИСВАИВАЮТСЯ модульным константам ядра (`apply()`).
Ядро читает их как обычные глобальные переменные — ни одна формула
не переписывалась. Список модулей, куда константа импортирована по
значению, перечислен явно: пропустишь модуль — он останется со
старым числом, поэтому каждая настройка знает свои адреса.
"""

from pydantic import BaseModel, Field

from core.storage import read_catalog, write_section


class SettingSpec(BaseModel):
    """Описание одной настройки для дашборда."""

    key: str
    title: str
    hint: str
    group: str
    unit: str = "мм"
    minimum: int
    maximum: int


# Каждая настройка знает, в каких модулях лежит её константа.
# Порядок: (имя_константы, [модули])
TARGETS: dict[str, list[str]] = {
    "DOOR_GAP": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "SHELF_SETBACK": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "BACK_GAP": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "COUNTERTOP_T": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "COUNTERTOP_OVERHANG": [
        "core.models.wardrobe", "core.geometry.wardrobe3d"],
    "KITCHEN_WALL_Y": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "DRAWER_FRONT_H": ["core.models.wardrobe"],
    "DRAWER_BOX_H": ["core.models.wardrobe"],
    "DRAWER_SIDE_CLEAR": ["core.models.wardrobe"],
    "MIN_DOOR_H": ["core.models.wardrobe"],
    "STD_MAX_DOOR_WIDTH": ["core.models.wardrobe"],
    "STD_MAX_LIFT_WIDTH": ["core.models.wardrobe"],
    "STD_MAX_SHELF_SPAN": ["core.models.wardrobe"],
    "STD_MIN_ROD_DEPTH": ["core.models.wardrobe"],
    "STD_MAX_DRAWER_WIDTH": ["core.models.wardrobe"],
    "STD_MIN_BASE": ["core.models.wardrobe"],
    "MIN_SECTION_WIDTH": ["core.models.wardrobe"],
    "MAX_PANEL_LEN": ["core.models.wardrobe"],
    "FRAME_W": ["core.models.wardrobe"],
    "FRAME_GROOVE": ["core.models.wardrobe"],
    "CORNICE_H": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "CORNICE_OUT": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "PILASTER_W": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "SLIDING_OVERLAP": ["core.models.wardrobe"],
    "SLIDING_MAX_LEAF": ["core.models.wardrobe"],
    "CARGO_TIER_H": ["core.models.wardrobe", "core.geometry.wardrobe3d"],
    "DRAWER_HDF_MAX_W": ["core.models.wardrobe"],
    "TIPOVER_H": ["core.models.wardrobe"],
}


class ProductionSettings(BaseModel):
    """Значения производственных параметров, мм."""

    # --- Зазоры и посадки ---
    DOOR_GAP: int = Field(default=2, ge=1, le=6)
    SHELF_SETBACK: int = Field(default=20, ge=0, le=60)
    BACK_GAP: int = Field(default=2, ge=0, le=10)
    DRAWER_SIDE_CLEAR: int = Field(default=26, ge=20, le=40)
    # --- Столешница ---
    COUNTERTOP_T: int = Field(default=38, ge=16, le=60)
    COUNTERTOP_OVERHANG: int = Field(default=20, ge=0, le=60)
    # --- Эргономика ---
    KITCHEN_WALL_Y: int = Field(default=1450, ge=1300, le=1700)
    DRAWER_FRONT_H: int = Field(default=200, ge=100, le=400)
    DRAWER_BOX_H: int = Field(default=150, ge=80, le=300)
    MIN_DOOR_H: int = Field(default=250, ge=150, le=500)
    # --- Стандарты прочности (предупреждения) ---
    STD_MAX_DOOR_WIDTH: int = Field(default=650, ge=400, le=900)
    STD_MAX_LIFT_WIDTH: int = Field(default=1800, ge=800, le=2400)
    STD_MAX_SHELF_SPAN: int = Field(default=900, ge=500, le=1400)
    STD_MIN_ROD_DEPTH: int = Field(default=500, ge=400, le=700)
    STD_MAX_DRAWER_WIDTH: int = Field(default=1000, ge=600, le=1400)
    STD_MIN_BASE: int = Field(default=60, ge=0, le=150)
    # --- Раскрой ---
    MIN_SECTION_WIDTH: int = Field(default=200, ge=100, le=500)
    MAX_PANEL_LEN: int = Field(default=2700, ge=1800, le=3200)
    DRAWER_HDF_MAX_W: int = Field(default=800, ge=400, le=1200)
    # --- Классика ---
    FRAME_W: int = Field(default=80, ge=50, le=140)
    FRAME_GROOVE: int = Field(default=10, ge=5, le=20)
    CORNICE_H: int = Field(default=90, ge=40, le=200)
    CORNICE_OUT: int = Field(default=40, ge=10, le=120)
    PILASTER_W: int = Field(default=60, ge=30, le=150)
    # --- Купе и карго ---
    SLIDING_OVERLAP: int = Field(default=30, ge=10, le=80)
    SLIDING_MAX_LEAF: int = Field(default=1100, ge=600, le=1500)
    CARGO_TIER_H: int = Field(default=330, ge=200, le=500)
    # --- Безопасность ---
    TIPOVER_H: int = Field(default=1800, ge=1000, le=2400)


# Описания для дашборда: технолог должен понимать, что он крутит
SPECS: list[SettingSpec] = [
    SettingSpec(key="DOOR_GAP", title="Зазор фасада по периметру",
                hint="Меньше — щели не видно, но дверь может задевать "
                     "соседнюю при перекосе корпуса",
                group="Зазоры и посадки", minimum=1, maximum=6),
    SettingSpec(key="SHELF_SETBACK", title="Отступ полки от фасада",
                hint="Полка не должна упираться в закрытую дверь",
                group="Зазоры и посадки", minimum=0, maximum=60),
    SettingSpec(key="BACK_GAP", title="Отступ задника от края",
                hint="Задник ХДФ уже корпуса с каждой стороны",
                group="Зазоры и посадки", minimum=0, maximum=10),
    SettingSpec(key="DRAWER_SIDE_CLEAR",
                title="Зазор ящика под направляющие",
                hint="Суммарно на две стороны: 26 = 13+13 под шариковые",
                group="Зазоры и посадки", minimum=20, maximum=40),
    SettingSpec(key="COUNTERTOP_T", title="Толщина столешницы",
                hint="38 — постформинг, 20 — камень, 16 — эконом",
                group="Столешница", minimum=16, maximum=60),
    SettingSpec(key="COUNTERTOP_OVERHANG", title="Свес столешницы вперёд",
                hint="Капли не текут на фасад; больше 40 — бьёт по коленям",
                group="Столешница", minimum=0, maximum=60),
    SettingSpec(key="KITCHEN_WALL_Y", title="Высота низа навесных шкафов",
                hint="От пола. Стандарт 1450: над столешницей 600 "
                     "рабочего просвета",
                group="Эргономика", minimum=1300, maximum=1700),
    SettingSpec(key="DRAWER_FRONT_H", title="Высота фасада ящика по умолчанию",
                hint="Применяется, когда высоты ящиков не заданы вручную",
                group="Эргономика", minimum=100, maximum=400),
    SettingSpec(key="DRAWER_BOX_H", title="Высота короба ящика",
                hint="Сам короб ниже фасада — фасад перекрывает зазоры",
                group="Эргономика", minimum=80, maximum=300),
    SettingSpec(key="MIN_DOOR_H", title="Минимальная высота дверцы",
                hint="Ниже — уже не дверь, а форточка: петли не встают",
                group="Эргономика", minimum=150, maximum=500),
    SettingSpec(key="STD_MAX_DOOR_WIDTH", title="Макс. ширина створки",
                hint="Шире — петли вырывает, дверь ведёт. Стандарт 650",
                group="Стандарты прочности", minimum=400, maximum=900),
    SettingSpec(key="STD_MAX_LIFT_WIDTH",
                title="Макс. ширина подъёмного фасада",
                hint="Предел механизма Aventos, обычно 1800",
                group="Стандарты прочности", minimum=800, maximum=2400),
    SettingSpec(key="STD_MAX_SHELF_SPAN", title="Макс. пролёт полки 16мм",
                hint="Длиннее — провисает под нагрузкой",
                group="Стандарты прочности", minimum=500, maximum=1400),
    SettingSpec(key="STD_MIN_ROD_DEPTH", title="Мин. глубина под штангу",
                hint="Плечики ~480мм: мельче — одежда упирается в дверь",
                group="Стандарты прочности", minimum=400, maximum=700),
    SettingSpec(key="STD_MAX_DRAWER_WIDTH", title="Макс. ширина ящика",
                hint="Шире — направляющие работают на излом",
                group="Стандарты прочности", minimum=600, maximum=1400),
    SettingSpec(key="STD_MIN_BASE", title="Мин. высота цоколя",
                hint="Ниже не встанет стандартная кухонная ножка",
                group="Стандарты прочности", minimum=0, maximum=150),
    SettingSpec(key="MIN_SECTION_WIDTH", title="Мин. ширина секции",
                hint="Уже — внутрь не влезет ни полка, ни ящик",
                group="Раскрой", minimum=100, maximum=500),
    SettingSpec(key="MAX_PANEL_LEN", title="Макс. длина цельной детали",
                hint="Лист 2800 минус подрезка. Длиннее — деталь режется "
                     "на части, стык на перегородке",
                group="Раскрой", minimum=1800, maximum=3200),
    SettingSpec(key="DRAWER_HDF_MAX_W",
                title="Ширина ящика, до которой дно ХДФ",
                hint="Шире — дно ЛДСП 16мм, иначе провисает",
                group="Раскрой", minimum=400, maximum=1200),
    SettingSpec(key="FRAME_W", title="Ширина бруска рамочного фасада",
                hint="Классика 70-100мм",
                group="Классика", minimum=50, maximum=140),
    SettingSpec(key="FRAME_GROOVE", title="Заход филёнки в паз",
                hint="С каждой стороны. Меньше 8 — филёнка выпадает",
                group="Классика", minimum=5, maximum=20),
    SettingSpec(key="CORNICE_H", title="Высота карниза",
                group="Классика", hint="Погонажная деталь сверху изделия",
                minimum=40, maximum=200),
    SettingSpec(key="CORNICE_OUT", title="Вынос карниза вперёд",
                group="Классика", hint="Насколько карниз выступает за фасад",
                minimum=10, maximum=120),
    SettingSpec(key="PILASTER_W", title="Ширина пилястры",
                group="Классика", hint="Накладная колонна между секциями",
                minimum=30, maximum=150),
    SettingSpec(key="SLIDING_OVERLAP", title="Нахлёст полотен купе",
                hint="Меньше 20 — между полотнами видна щель",
                group="Купе и карго", minimum=10, maximum=80),
    SettingSpec(key="SLIDING_MAX_LEAF", title="Макс. ширина полотна купе",
                hint="Шире — полотно тяжёлое, ролики изнашиваются",
                group="Купе и карго", minimum=600, maximum=1500),
    SettingSpec(key="CARGO_TIER_H", title="Шаг корзин карго",
                hint="330 = бутылка 300мм + запас на подъём",
                group="Купе и карго", minimum=200, maximum=500),
    SettingSpec(key="TIPOVER_H",
                title="Высота, с которой мебель крепится к стене",
                hint="EN 14749, анти-опрокидывание. Выше — обязательно",
                group="Безопасность", minimum=1000, maximum=2400),
]

SETTINGS = ProductionSettings()


def apply(values: ProductionSettings) -> None:
    """Разложить значения по константам ядра.

    Именно здесь настройка становится рабочей: формулы читают
    константы модуля, поэтому подмена значения меняет расчёт сразу,
    без переписывания кода.
    """
    import importlib

    for key, modules in TARGETS.items():
        val = getattr(values, key, None)
        if val is None:
            continue
        for mod_name in modules:
            try:
                mod = importlib.import_module(mod_name)
            except ImportError:
                continue
            if hasattr(mod, key):
                setattr(mod, key, val)


def reload_settings() -> None:
    """Перечитать настройки из файла и применить их к ядру."""
    global SETTINGS
    raw = read_catalog().get("settings")
    if isinstance(raw, list):        # старый формат — список из одного
        raw = raw[0] if raw else None
    SETTINGS = ProductionSettings(**raw) if raw else ProductionSettings()
    apply(SETTINGS)


def save_settings(values: ProductionSettings) -> None:
    global SETTINGS
    SETTINGS = values
    write_section("settings", values.model_dump())
    apply(values)


def reset_settings() -> None:
    save_settings(ProductionSettings())
