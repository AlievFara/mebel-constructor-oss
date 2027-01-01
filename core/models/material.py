"""Материалы и кромки.

Все размеры в проекте — миллиметры (int).

MATERIALS — каталог материалов. Сейчас захардкожен, в будущем
переезжает в БД и управляется из админ-панели: там будут добавляться
материалы, реальные фото листов (texture_url), цены, размеры листов,
виды фурнитуры и наценки. Структура Material уже готова к этому.
"""

from enum import Enum

from pydantic import BaseModel

from core.storage import read_catalog, write_section


class MaterialType(str, Enum):
    """Тип листового материала."""

    LDSP = "ldsp"  # ЛДСП — корпус, полки, двери
    HDF = "hdf"    # ХДФ (ДВП) — задняя стенка
    # МДФ — фрезеруется и красится, поэтому только из него делают
    # рамочные фасады с филёнкой, гнутые и реечные фасады.
    # Из ЛДСП рамочный фасад не делают: кромка не держит фрезеровку.
    MDF = "mdf"
    # Камень для столешниц: кварцевый агломерат, акрил, натуральный.
    # В листовой раскрой ЛДСП не попадает — режется отдельно
    STONE = "stone"


class Material(BaseModel):
    """Листовой материал (единица каталога).

    color_hex — базовый цвет для 3D-превью;
    texture_url — фото реального листа (грузится админом, пока None);
    grain_matters — важно ли направление текстуры при раскрое.
    """

    id: str
    name: str
    type: MaterialType
    thickness: int          # мм
    sheet_length: int       # мм, стандартный лист
    sheet_width: int        # мм
    price_per_sheet: int    # сум
    color_hex: str = "#c9a165"
    texture_url: str | None = None
    grain_matters: bool = True

    # Материалы сравниваем и группируем по id
    def __hash__(self) -> int:
        return hash(self.id)


class EdgeType(str, Enum):
    """Кромка на торце детали."""

    NONE = "none"      # без кромки (невидимый торец)
    THIN = "thin"      # 0.4 мм — внутренние видимые торцы
    THICK = "thick"    # 2 мм — фасады и лицевые торцы


def _ldsp(id_: str, name: str, color: str, price: int) -> Material:
    return Material(
        id=id_, name=name, type=MaterialType.LDSP,
        thickness=16, sheet_length=2800, sheet_width=2070,
        price_per_sheet=price, color_hex=color, grain_matters=True,
    )


def _mdf(id_: str, name: str, color: str, price: int) -> Material:
    """МДФ 19мм: рамочные и фрезерованные фасады.

    Толще ЛДСП (19 вместо 16) — так делают фасады, чтобы рамка
    держала филёнку в пазу и фасад не «вело».
    """
    return Material(
        id=id_, name=name, type=MaterialType.MDF,
        thickness=19, sheet_length=2800, sheet_width=2070,
        price_per_sheet=price, color_hex=color, grain_matters=False,
    )


def _stone(id_: str, name: str, color: str, price: int) -> Material:
    """Камень для столешниц: плита 3050×1400, толщина 20мм."""
    return Material(
        id=id_, name=name, type=MaterialType.STONE,
        thickness=20, sheet_length=3050, sheet_width=1400,
        price_per_sheet=price, color_hex=color, grain_matters=False,
    )


# ЗАВОДСКОЙ каталог материалов. Это значения «из коробки»: как только
# администратор что-то изменит через дашборд, главным становится
# data/catalog.json, а этот список остаётся только для первого запуска
# и кнопки «сбросить к заводскому».
BUILTIN_MATERIALS: list[Material] = [
        _ldsp("ldsp_sonoma", "ЛДСП 16мм Дуб сонома", "#c9a165", 450_000),
        _ldsp("ldsp_sonoma_truffle", "ЛДСП 16мм Дуб сонома трюфель", "#8a6a4b", 455_000),
        _ldsp("ldsp_wenge", "ЛДСП 16мм Венге", "#4a3626", 470_000),
        _ldsp("ldsp_white", "ЛДСП 16мм Белый", "#f4f3f0", 430_000),
        _ldsp("ldsp_white_gloss", "ЛДСП 16мм Белый глянец", "#ffffff", 520_000),
        _ldsp("ldsp_grey", "ЛДСП 16мм Серый графит", "#9a9ea3", 460_000),
        _ldsp("ldsp_anthracite", "ЛДСП 16мм Антрацит", "#3d4147", 465_000),
        _ldsp("ldsp_kraft_oak", "ЛДСП 16мм Дуб крафт золотой", "#b58a52", 475_000),
        _ldsp("ldsp_wotan_oak", "ЛДСП 16мм Дуб вотан", "#a89070", 480_000),
        _ldsp("ldsp_shimo_ash", "ЛДСП 16мм Ясень шимо светлый", "#d6c9b2", 450_000),
        _ldsp("ldsp_shimo_dark", "ЛДСП 16мм Ясень шимо тёмный", "#7d6a55", 455_000,),
        _ldsp("ldsp_walnut", "ЛДСП 16мм Орех экко", "#8d5f3d", 470_000),
        _ldsp("ldsp_beton", "ЛДСП 16мм Бетон чикаго", "#adaaa2", 485_000),
        _ldsp("ldsp_cashmere", "ЛДСП 16мм Кашемир", "#d9d2c5", 465_000),
        _ldsp("ldsp_blue_fjord", "ЛДСП 16мм Фьорд синий", "#4f6d8c", 490_000),
        _ldsp("ldsp_sage", "ЛДСП 16мм Шалфей", "#8fa08a", 490_000),
        # --- Декоры по образцам ЛДСП (открытые источники) ---
        # Тёплая группа: ольха, груша, вишня — классика и кантри
        _ldsp("ldsp_alder", "ЛДСП 16мм Ольха", "#d99b5a", 445_000),
        _ldsp("ldsp_pear_wild", "ЛДСП 16мм Груша дикая", "#c0632f", 450_000),
        _ldsp("ldsp_pear", "ЛДСП 16мм Груша", "#d9a05a", 450_000),
        _ldsp("ldsp_cherry_oxford", "ЛДСП 16мм Вишня оксфорд",
              "#c25a2a", 455_000),
        # Ореховая группа: от светлого до тёмного
        _ldsp("ldsp_walnut_light", "ЛДСП 16мм Орех светлый",
              "#b5622f", 460_000),
        _ldsp("ldsp_walnut_dark", "ЛДСП 16мм Орех тёмный",
              "#4a2c1d", 465_000),
        _ldsp("ldsp_walnut_rot", "ЛДСП 16мм Орех гнилой",
              "#7a3f2a", 465_000),
        _ldsp("ldsp_mahogany", "ЛДСП 16мм Махонь", "#5a1f14", 480_000),
        # Дубовая группа — основа современных проектов
        _ldsp("ldsp_oak_light2", "ЛДСП 16мм Дуб ясный", "#e0c98a", 455_000),
        _ldsp("ldsp_oak_sedan", "ЛДСП 16мм Дуб седан", "#cbb37e", 455_000),
        _ldsp("ldsp_oak_rustic", "ЛДСП 16мм Дуб рустик", "#8a6a2f", 470_000),
        _ldsp("ldsp_oak_bavaria", "ЛДСП 16мм Дуб бавария",
              "#e8a95a", 460_000),
        _ldsp("ldsp_oak_bleached", "ЛДСП 16мм Дуб отбеленный",
              "#e2d8c0", 465_000),
        _ldsp("ldsp_oak_white", "ЛДСП 16мм Дуб белёный", "#d8d4c8", 465_000),
        # Светлая группа
        _ldsp("ldsp_beech", "ЛДСП 16мм Бук", "#f0c98a", 445_000),
        _ldsp("ldsp_birch", "ЛДСП 16мм Берёза", "#f2e0b8", 445_000),
        # --- Тонировки дуба под классику с патиной (образец 4) ---
        _mdf("mdf_oak_patina_black", "МДФ 19мм Дуб патина чёрная",
             "#9a8555", 1_290_000),
        _mdf("mdf_oak_patina_white", "МДФ 19мм Дуб патина белая",
             "#d9cbb0", 1_290_000),
        _mdf("mdf_oak_light", "МДФ 19мм Дуб светлый", "#d4a94f", 1_240_000),
        _mdf("mdf_walnut_brown", "МДФ 19мм Орех коричневый",
             "#8a4a22", 1_260_000),
        _mdf("mdf_walnut_patina", "МДФ 19мм Орех патина чёрная",
             "#6b3a1c", 1_300_000),
        # --- Камень для столешниц (образец 2) ---
        _stone("stone_carrara", "Камень Мрамор белый (каррара)",
               "#f0f0ee", 4_200_000),
        _stone("stone_travertine", "Камень Травертин серый",
               "#b8b0a4", 3_900_000),
        _stone("stone_emperador", "Камень Эмперадор тёмный",
               "#4a3226", 4_600_000),
        _stone("stone_concrete", "Камень Бетон серый", "#adaaa2", 3_400_000),
        # МДФ под покраску: классика (рамка + филёнка), патина, реечные
        _mdf("mdf_white", "МДФ 19мм Белый эмаль", "#f6f5f2", 1_150_000),
        _mdf("mdf_ivory", "МДФ 19мм Слоновая кость", "#efe6d2", 1_180_000),
        _mdf("mdf_cream", "МДФ 19мм Ваниль", "#e8dcc3", 1_180_000),
        _mdf("mdf_olive", "МДФ 19мм Оливковый", "#7d8466", 1_220_000),
        _mdf("mdf_graphite", "МДФ 19мм Графит", "#40454b", 1_220_000),
        _mdf("mdf_walnut", "МДФ 19мм Орех тёмный", "#5d4433", 1_260_000),
        Material(
            id="hdf_4", name="ХДФ 4мм (задник)", type=MaterialType.HDF,
            thickness=4, sheet_length=2800, sheet_width=2070,
            price_per_sheet=120_000, color_hex="#cfc0a5", grain_matters=False,
        ),
]

# Живой каталог: наполняется из файла при импорте. Словарь НИКОГДА не
# пересоздаётся (только очищается и заполняется) — иначе модули,
# импортировавшие его по ссылке, увидят старые данные.
MATERIALS: dict[str, Material] = {}


def _apply(items: list[Material]) -> None:
    MATERIALS.clear()
    MATERIALS.update({m.id: m for m in items})


def reload_materials() -> None:
    """Перечитать материалы из файла (или засеять заводскими)."""
    raw = read_catalog().get("materials")
    if raw is None:
        _apply(BUILTIN_MATERIALS)
        return
    _apply([Material(**m) for m in raw])


def save_materials() -> None:
    """Сохранить текущий каталог в файл — он становится главным."""
    write_section("materials", [m.model_dump() for m in MATERIALS.values()])


def sync_materials() -> int:
    """Добрать заводские декоры, которых нет в каталоге.

    Нужно после обновления версии: новые декоры приезжают, а цены и
    правки администратора остаются нетронутыми. Удалённые позиции
    вернутся — это осознанно: «добрать» и значит «показать всё, что
    есть в поставке».
    """
    added = 0
    for m in BUILTIN_MATERIALS:
        if m.id not in MATERIALS:
            MATERIALS[m.id] = m
            added += 1
    if added:
        save_materials()
    return added


def reset_materials() -> None:
    """Вернуть заводской каталог (кнопка в дашборде)."""
    _apply(BUILTIN_MATERIALS)
    save_materials()


reload_materials()


def get_material(material_id: str) -> Material:
    """Материал по id с понятной ошибкой."""
    if material_id not in MATERIALS:
        raise ValueError(f"Материал '{material_id}' не найден в каталоге")
    return MATERIALS[material_id]


def get_hdf() -> Material:
    """Материал задника. Берётся из каталога — админ правит цену.

    Если админ удалил ХДФ из каталога, откатываемся на заводской:
    задник обязан быть у любого шкафа, оставить его без материала
    нельзя.
    """
    if "hdf_4" in MATERIALS:
        return MATERIALS["hdf_4"]
    return next(m for m in BUILTIN_MATERIALS if m.id == "hdf_4")


# Обратная совместимость со старым кодом/тестами
LDSP_16 = next(m for m in BUILTIN_MATERIALS if m.id == "ldsp_sonoma")
HDF_4 = next(m for m in BUILTIN_MATERIALS if m.id == "hdf_4")

# Толщина кромки в мм — на неё уменьшается деталь при распиле,
# чтобы после кромления выйти в проектный размер.
EDGE_THICKNESS: dict[EdgeType, float] = {
    EdgeType.NONE: 0.0,
    EdgeType.THIN: 0.4,
    EdgeType.THICK: 2.0,
}
