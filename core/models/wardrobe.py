"""Параметрическая модель распашного шкафа.

Из параметров (габариты, секции, полки, двери) строится полный
список панелей и фурнитуры.

Принятые конструктивные правила (ПРОВЕРИТЬ С МЕБЕЛЬЩИКОМ):
- Корпус из ЛДСП 16мм.
- Крыша и дно ВКЛАДНЫЕ (между боками).
- Задник ХДФ 4мм, накладной, минус 2мм с каждой стороны.
- Цоколь: дно поднято на высоту цоколя, планка цоколя спереди.
- Полки вкладные, глубина = глубина корпуса − 20мм (отступ от фасада).
- Двери накладные: перекрывают корпус, зазор 2мм по периметру
  и 4мм суммарно между дверями.
- Кромка: фасады — 2мм по кругу; лицевые торцы корпуса — 0.4мм.
"""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from core.models.accessories import get_accessory
from core.models.appliance_gaps import (
    COUNTERTOP_OVER_STOVE,
    MIN_MEZZANINE_H,
)
from core.models.fittings import get_fitting
from core.models.material import (
    EdgeType,
    MaterialType,
    get_hdf,
    get_material,
)
from core.models.panel import Edges, Panel
from core.models.product import Fitting, Product


def _fit(fitting_id: str, quantity: int, name: str | None = None) -> Fitting:
    """Позиция фурнитуры с ценой из каталога."""
    item = get_fitting(fitting_id)
    return Fitting(
        name=name or item.name,
        quantity=quantity,
        unit=item.unit,
        price_per_unit=item.price_per_unit,
    )

T = 16          # толщина ЛДСП, мм
BACK_GAP = 2    # отступ задника с каждой стороны, мм
DOOR_GAP = 2    # зазор двери по периметру, мм
SHELF_SETBACK = 20  # отступ полки от фасада, мм


MIN_SECTION_WIDTH = 200   # минимальная ширина секции, мм
MAX_SECTION_WIDTH = 2700  # полка не может быть длиннее листа ЛДСП
MAX_PANEL_LEN = 2700      # макс. длина цельной детали (лист 2800 − подрезка)

# Правила мебелестроения для предупреждений (не жёсткие запреты):
STD_MAX_DOOR_WIDTH = 650     # шире — вырывает петли, дверь ведёт
STD_MAX_LIFT_WIDTH = 1800    # предел ширины подъёмного фасада (Aventos)
STD_MAX_SHELF_SPAN = 900     # длиннее — полка 16мм провисает под нагрузкой
STD_MIN_ROD_DEPTH = 500      # глубина шкафа со штангой (плечики ~480мм)
STD_MAX_DRAWER_WIDTH = 1000  # шире — направляющие работают на излом
STD_MIN_BASE = 60            # цоколь ниже — не встанет обычная кухонная ножка
DRAWER_FRONT_H = 200     # высота фасада ящика, мм
DRAWER_BOX_H = 150       # высота корпуса ящика, мм
MIN_DOOR_H = 250         # минимум высоты дверцы: меньше делать нет смысла
DRAWER_SIDE_CLEAR = 26   # зазор под направляющие (13мм с каждой стороны)
# Стандартный ряд длин направляющих: 250-550мм с шагом 50.
# Направляющих «460мм» в продаже НЕ СУЩЕСТВУЕТ — короб ящика обязан
# строиться под ближайшую стандартную длину, иначе мастер купит 450
# и получит короб, который не совпадает с деталировкой.
SLIDE_LENGTHS = (250, 300, 350, 400, 450, 500, 550)
SLIDE_REAR_GAP = 60   # запас за ящиком: направляющая + коммуникации
# Дно ящика: до этой ширины хватает накладного ХДФ 4мм, шире —
# дно провисает под посудой/бельём, кладём вкладное ЛДСП 16мм.
# Так делают производства: тонкое дно дешевле, но только пока держит.
DRAWER_HDF_MAX_W = 800


def slide_length(depth: int) -> int:
    """Стандартная длина направляющей для этой глубины корпуса."""
    fit = [ln for ln in SLIDE_LENGTHS if ln <= depth - SLIDE_REAR_GAP]
    return fit[-1] if fit else SLIDE_LENGTHS[0]


# Анти-опрокидывание (EN 14749): мебель выше — крепится к стене
TIPOVER_H = 1800
KITCHEN_WALL_Y = 1450    # высота низа навесного кухонного шкафа от пола, мм
COUNTERTOP_T = 38        # толщина столешницы, мм
COUNTERTOP_OVERHANG = 20 # свес столешницы спереди, мм

# Типы корпусной мебели, которые строит этот билдер
CabinetType = Literal[
    "wardrobe",      # шкаф распашной (спальня)
    "dresser",       # тумба (спальня)
    "trumo",         # трюмо: тумба + зеркало (спальня)
    "kitchen_base",  # кухонный напольный шкаф (со столешницей)
    "kitchen_wall",  # кухонный навесной шкаф (без ящиков и цоколя)
    "shelving",      # стеллаж (офис): открытый, без дверей
    # Гардеробная система: открытые стойки без задней стенки и дверей,
    # несколько штанг в секции, разная глубина секций, подсветка полок
    "wardrobe_system",
]

# Стандарты гардеробной (практика проектирования):
# длинная одежда (пальто, платья) требует 1400мм чистой высоты,
# короткая (рубашки, пиджаки) — 900-1200мм, антресоль — от 500мм.
WARDROBE_LONG_H = 1400
WARDROBE_SHORT_MIN = 900
WARDROBE_SHORT_MAX = 1200
WARDROBE_MEZZ_MIN = 500

MirrorShape = Literal["rect", "oval", "arch", "round"]

# Тип фасада — тренд 2026: глухой, витрина со стеклом, зеркало.
# Влияет и на вид, и на смету (стекло дороже ЛДСП).
# Классика: frame — рамка + филёнка, frame_glass — рамка + стекло,
# lattice — рамка + решётка/ротанг. Это НЕ «другой цвет»: рамочный
# фасад режется пятью деталями вместо одной.
FacadeKind = Literal[
    "solid", "glass", "mirror", "frame", "frame_glass", "lattice",
]

# --- КАРГО: выкатной стоячий модуль (бутылочница, модуль специй) ---
# Узкая секция целиком выезжает вперёд вместе с фасадом. Стандартный
# ряд ширин корпуса: 150/200/300/400/450мм — под них делают механизмы
CARGO_WIDTHS = (150, 200, 300, 400, 450)
CARGO_MIN_W = 130        # уже — механизма не существует
CARGO_MAX_W = 500        # шире — это уже обычный шкаф с полками
CARGO_TIER_H = 330       # шаг корзин по высоте (бутылка 300мм + запас)
CARGO_SIDE_CLEAR = 30    # зазор на механизм с двух сторон

# Узор решётчатой вставки. На раскрой не влияет (вставка тех же
# габаритов), влияет на цену и вид: ротанг дороже фрезерованной сетки
LatticePattern = Literal["mesh", "diagonal", "slats", "rattan"]

# Рисунок раскладки витража. Классика редко бывает прямой сеткой:
# на референсах — перекрещенные дуги, «песочные часы», готика
GlassStyle = Literal[
    "grid",       # прямая сетка (модерн, алюминиевый профиль)
    "arch",       # арочный верх
    "hourglass",  # «песочные часы»: две встречные дуги
    "cross_arcs", # перекрещенные дуги ромбом (классика премиум)
    "gothic",     # стрельчатая готика
    "diamond",    # ромбовидная решётка по всему стеклу
]

# Рамочные фасады: рамка из брусков + вставка в паз
FRAME_KINDS = ("frame", "frame_glass", "lattice")
FRAME_W = 80        # ширина бруска рамы, мм (классика 70-100)
FRAME_GROOVE = 10   # заход вставки в паз рамы с каждой стороны, мм

# Отделка фасада: на раскрой НЕ влияет, влияет на цену и вид.
# slatted — реечный фасад: фрезеровка вертикальными рейками,
# считается погонажом фрезеровки, лист остаётся тем же.
FacadeFinish = Literal["plain", "patina", "gloss", "slatted"]
SLAT_STEP = 50   # шаг реек на реечном фасаде, мм

# Цвет профиля вокруг стекла: визуал + фурнитура в смету
FrameColor = Literal["none", "silver", "black", "gold"]

# Радиусная угловая полка: четверть круга. В раскрое считается по
# ОПИСАННОМУ прямоугольнику R×R с пометкой радиуса — пильный центр
# режет квадрат, радиус выкружной пилой уже по разметке.
CORNER_SHELF_MIN_R = 150

# Карниз сверху изделия — погонажная деталь.
# dentil — карниз с зубчатым поясом (классика премиум, фото 3/4/10)
CorniceKind = Literal["none", "simple", "carved", "dentil"]

# --- КЛАССИЧЕСКИЙ ДЕКОР ---
# Накладка по центру фасада: розетка, картуш, резьба по периметру.
# Штучная работа, в листовой раскрой не идёт
FacadeDecor = Literal["none", "rosette", "cartouche", "carving"]
# Пилястра: гладкая, с каннелюрами (рифлёная), с резной капителью
PilasterStyle = Literal["plain", "fluted", "carved"]
CAPITAL_H = 140      # высота капители пилястры, мм

# --- СТЕКЛО ---
# Тон стекла: прозрачное, бронза, графит, матовое (сатинато)
GlassTint = Literal["clear", "bronze", "graphite", "matte"]

# --- ГНУТЫЕ ФАСАДЫ ---
# Радиусный фасад делают вакуумным прессованием на шаблоне.
# Минимальный радиус для МДФ 19мм — 300мм, круче ломается
CURVED_MIN_R = 300
CURVED_MAX_W = 900   # шире гнуть нечем: пресс-форма ограничена
CORNICE_H = 90      # высота карниза, мм
CORNICE_OUT = 40    # вынос карниза вперёд от фасада, мм
PILASTER_W = 60     # ширина пилястры (накладной колонны), мм
PILASTER_OUT = 25   # вынос пилястры вперёд от фасада, мм


class GlassGrid(BaseModel):
    """Раскладка витража: переплёт делит стекло на ячейки.

    cols/rows = 1 — раскладки нет (цельное стекло).
    arch — устаревший флаг, оставлен для совместимости: то же, что
    style="arch".
    style — рисунок переплёта. Классика премиум почти всегда
    криволинейная (дуги, «песочные часы», готика), прямая сетка —
    это модерн с алюминиевым профилем.
    """

    cols: int = Field(default=1, ge=1, le=8)
    rows: int = Field(default=1, ge=1, le=8)
    arch: bool = False
    style: GlassStyle = "grid"

    @model_validator(mode="after")
    def _sync_arch(self) -> "GlassGrid":
        # Старые проекты слали arch=true без style
        if self.arch and self.style == "grid":
            self.style = "arch"
        if self.style == "arch":
            self.arch = True
        return self

# Как открывается фасад. ПРАВИЛО ЯДРА (стандарт производства):
# - lift (вверх, Blum Aventos) — только ВЕРХНЯЯ зона: навесные
#   шкафы или секции, чья дверная зона выше середины изделия;
# - drop (откидной вниз: секретер, барная секция) — только НИЖНЯЯ
#   зона, на навесных запрещён;
# - swing (распашной) — без ограничений;
# - sliding (купе) — на всё изделие сразу, только для мебели, где
#   такие системы реально ставят (см. SLIDING_TYPES).
OpenKind = Literal["swing", "lift", "drop", "sliding"]

# Где ставят двери-купе: шкафы, гардеробные, тумбы-слайдеры,
# офисные стеллажи. На кухне купе не делают: нижний рельс у плиты
# забивается жиром и крошками, полотно перекрывает половину проёма.
SLIDING_TYPES = ("wardrobe", "wardrobe_system", "dresser", "shelving")
SLIDING_OVERLAP = 30    # нахлёст соседних полотен купе, мм
SLIDING_MAX_LEAF = 1100  # шире полотно — тяжёлое, ролики изнашиваются
# Ниже этой высоты вся мебель считается «нижней зоной»: тумба 800мм
# целиком в зоне откидного вниз
LOW_FURNITURE_H = 1200


class Rod(BaseModel):
    """Штанга в секции.

    below_shelf — под чем висит штанга:
    0 = под крышей (или верхом секции), k = под k-й полкой снизу (1-based).

    y — ручная высота ОСИ штанги от пола, мм. Задана — главнее
    below_shelf. Нужна гардеробной: в одной секции висят две-три
    штанги на разной высоте, и «под полкой» их уже не описать.
    """

    section: int = Field(ge=0)
    below_shelf: int = Field(default=0, ge=0)
    y: int | None = Field(default=None, ge=0)


class WardrobeParams(BaseModel):
    """Входные параметры корпусной мебели (шкаф, тумба, кухня...)."""

    product_type: CabinetType = "wardrobe"
    width: int = Field(ge=300, le=8000, description="Ширина, мм")
    height: int = Field(ge=350, le=2700, description="Высота, мм")
    depth: int = Field(ge=300, le=800, description="Глубина, мм")
    sections: int = Field(default=2, ge=1, le=12, description="Число секций")
    shelves_per_section: list[int] = Field(
        default_factory=list,
        description="Кол-во полок в каждой секции (по числу секций)",
    )
    section_widths: list[int] | None = Field(
        default=None,
        description="Индивидуальные ширины секций, мм (сумма = полезная ширина)",
    )
    rods: list[Rod] = Field(
        default_factory=list,
        description="Штанги: секция + позиция (под крышей / под полкой)",
    )
    drawers_per_section: list[int] = Field(
        default_factory=list,
        description="Выдвижные ящики внизу каждой секции (0-6)",
    )
    # Высота зоны ящиков в каждой секции, мм. 0 = авто (N×160).
    # Если равна внутренней высоте секции — вся секция из ящиков.
    drawer_zone_per_section: list[int] = Field(default_factory=list)
    # Индивидуальные высоты фасадов ящиков по секциям, мм.
    # [] = авто (равные). Если заданы все высоты секции — зона ящиков
    # равна их сумме: пользователь сам рисует ящики под себя.
    drawer_heights_per_section: list[list[int]] = Field(default_factory=list)
    # Где стоят ящики в секции: False = внизу (по умолчанию),
    # True = вверху. Дверца занимает оставшуюся зону — снизу или сверху.
    drawers_on_top_per_section: list[bool] = Field(default_factory=list)
    # Есть ли дверца в ВЕРХНЕЙ зоне (над ящиками) каждой секции.
    # None = авто (True для всех, кроме стеллажа/ниш).
    door_per_section: list[bool] | None = Field(default=None)
    doors: int = Field(default=2, ge=0, le=13,
                       description="УСТАРЕЛО: используется door_per_section")
    base_height: int = Field(default=80, ge=0, le=150, description="Высота цоколя, мм")
    body_material: str = Field(
        default="ldsp_sonoma", description="id материала корпуса из каталога",
    )
    facade_material: str = Field(
        default="ldsp_white", description="id материала фасадов из каталога",
    )
    worklight: bool = Field(
        default=False,
        description="LED-подсветка рабочей зоны (только навесные кухонные)",
    )
    # Вид фасада: глухой / витрина со стеклом / зеркало
    facade_kind: FacadeKind = "solid"
    # Механизм открывания: распашной или подъёмный (Aventos)
    open_kind: OpenKind = "swing"
    # Отделка фасада (патина, глянец) — цена, но не раскрой
    facade_finish: FacadeFinish = "plain"
    # Раскладка витража: переплёт по стеклу, в смету идёт погонажом
    glass_grid: GlassGrid = Field(default_factory=GlassGrid)
    # Карниз сверху: погонажная деталь, НЕ листовой раскрой
    cornice: CorniceKind = "none"
    # Пилястры (накладные колонны) между секциями — тоже погонаж
    pilasters: bool = False
    # Механизм открывания ПО СЕКЦИЯМ: в одном ряду шкаф над вытяжкой
    # подъёмный, соседние распашные. None = у всех open_kind.
    open_kind_per_section: list[OpenKind] | None = None
    # Цвет профиля вокруг стекла (чёрный алюминий — тренд)
    frame_color: FrameColor = "none"
    # Секции с РАДИУСНЫМИ угловыми полками: открытый скруглённый
    # модуль сбоку гарнитура. Полки — четверть круга.
    corner_shelf_sections: list[int] = Field(default_factory=list)
    # КАРГО: секции-выкатные стоячие модули (бутылочница, специи).
    # Вся секция выезжает вперёд вместе с фасадом
    cargo_sections: list[int] = Field(default_factory=list)
    # Узор решётчатой вставки (facade_kind="lattice")
    lattice_pattern: LatticePattern = "mesh"
    # --- Классический декор ---
    # Резная накладка на фасады (розетка/картуш/резьба по периметру)
    facade_decor: FacadeDecor = "none"
    # Стиль пилястры: гладкая, каннелюры, резная капитель
    pilaster_style: PilasterStyle = "plain"
    # Портал над вытяжкой: декоративная арка вокруг вытяжки (фото 3/4)
    hood_portal: bool = False
    # --- Стекло и формы ---
    glass_tint: GlassTint = "clear"
    # Секции с ГНУТЫМ радиусным фасадом (угловые шкафы, фото 4)
    curved_facade_sections: list[int] = Field(default_factory=list)
    # Купе: горизонтальные профили-разделители на полотне (фото 6).
    # 0 = полотно цельное, 2 = полотно делится на 3 части
    sliding_dividers: int = Field(default=0, ge=0, le=4)
    # Отдельный материал СТОЛЕШНИЦЫ: камень/дерево не совпадает
    # с корпусом. None = как корпус (старое поведение).
    countertop_material: str | None = None
    # Настройки зеркала (только трюмо)
    mirror_shape: MirrorShape = "rect"
    mirror_width: int | None = Field(default=None, ge=200, le=2000)
    mirror_height: int = Field(default=800, ge=300, le=1500)
    # Секции-ниши под встраиваемую технику: без полок, ящиков,
    # дверей и дна — техника стоит в проёме, корпус вокруг неё
    niche_sections: list[int] = Field(default_factory=list)
    # Секции под мойку: полок и ящиков нет (правило), двери и дно
    # остаются, столешница цела — мастер вырезает отверстие под чашу
    sink_sections: list[int] = Field(default_factory=list)
    # Наполнение каждой секции: id из каталога accessories.
    # Сушилка, карго, брючница, корзины — попадают в смету отдельно.
    accessories_per_section: list[list[str]] = Field(default_factory=list)
    # Ручная высота установки наполнения от пола, мм.
    # Ключ "секция:id_наполнения". Пусто = авто по эргономике —
    # но пользователь вправе поставить сушилку туда, куда хочет.
    accessory_y: dict[str, int] = Field(default_factory=dict)
    # Секции под технику, задвигаемую ПОД СТОЛЕШНИЦУ (посудомойка,
    # стиральная машина): дна, полок и дверей нет, но столешница
    # сверху идёт сплошняком — в отличие от сквозной ниши под плиту
    undercounter_sections: list[int] = Field(default_factory=list)
    # Высота проёма ниши в каждой секции, мм. 0 = ниша на всю высоту
    # секции. Если задана и над ней остаётся место — строится
    # АНТРЕСОЛЬ: полка-дно на верху проёма, выше обычная секция
    # с полками и дверцей. Так шкаф «проглатывает» холодильник, а не
    # оставляет над ним дыру до крыши.
    niche_height_per_section: list[int] = Field(default_factory=list)
    # Индивидуальная ГЛУБИНА каждой секции, мм. [] = все p.depth.
    # В гардеробной соседние секции делают разной глубины: под
    # пальто нужно 600, под полки для белья хватает 400. Фасадная
    # плоскость общая, мелкая секция «отступает» назад к стене.
    depth_per_section: list[int] = Field(default_factory=list)
    # Подсветка КАЖДОЙ полки секции (не одна лента на секцию).
    # [] = выключено. Витрина/гардеробная светятся по всем ярусам.
    led_shelves_per_section: list[bool] = Field(default_factory=list)
    # Ящики БЕЗ фасада (открытый короб) — гардеробная система.
    # Фасада в раскрое нет, ручки нет, передняя стенка корпусная.
    open_drawers_per_section: list[bool] = Field(default_factory=list)
    # Навесные секции со встроенной вытяжкой: дна нет (вытяжка
    # снизу), полки только выше корпуса вытяжки
    hood_sections: list[int] = Field(default_factory=list)
    # Высота корпуса встраиваемой вытяжки, мм (для расчёта полок)
    hood_height: int = Field(default=350, ge=200, le=600)

    def usable_width(self) -> int:
        """Полезная ширина: внутренняя минус перегородки."""
        return self.width - 2 * T - (self.sections - 1) * T

    @model_validator(mode="after")
    def _validate(self) -> "WardrobeParams":
        # Если полки не заданы — по 3 полки в каждую секцию по умолчанию
        if not self.shelves_per_section:
            self.shelves_per_section = [3] * self.sections
        if len(self.shelves_per_section) != self.sections:
            raise ValueError("shelves_per_section должен совпадать с числом секций")
        # Индивидуальные ширины: количество и сумма должны сходиться
        if self.section_widths is not None:
            if len(self.section_widths) != self.sections:
                raise ValueError("section_widths должен совпадать с числом секций")
            if any(w < MIN_SECTION_WIDTH for w in self.section_widths):
                raise ValueError(f"Минимальная ширина секции {MIN_SECTION_WIDTH}мм")
            if any(w > MAX_SECTION_WIDTH for w in self.section_widths):
                raise ValueError(
                    f"Максимальная ширина секции {MAX_SECTION_WIDTH}мм "
                    "(полка не может быть длиннее листа) — добавь секцию"
                )
            if sum(self.section_widths) != self.usable_width():
                raise ValueError(
                    f"Сумма ширин секций {sum(self.section_widths)} != "
                    f"полезной ширине {self.usable_width()}"
                )
        for rod in self.rods:
            if not 0 <= rod.section < self.sections:
                raise ValueError(f"Секции {rod.section} не существует")
            if rod.y is not None:
                # Ручная высота: привязка к полке уже не нужна
                if rod.y > self.height:
                    raise ValueError(
                        f"Штанга на {rod.y}мм выше шкафа ({self.height}мм)")
                continue
            if rod.below_shelf > self.shelves_per_section[rod.section]:
                raise ValueError(
                    f"Секция {rod.section}: нет полки {rod.below_shelf} для штанги"
                )
        # Ящики: по числу секций, навесным кухонным шкафам запрещены
        if not self.drawers_per_section:
            self.drawers_per_section = [0] * self.sections
        if len(self.drawers_per_section) != self.sections:
            raise ValueError("drawers_per_section должен совпадать с числом секций")
        for n in self.drawers_per_section:
            if not 0 <= n <= 6:
                raise ValueError("Ящиков в секции может быть 0-6")
        if self.product_type == "kitchen_wall":
            if any(self.drawers_per_section):
                raise ValueError("В навесных кухонных шкафах ящиков не бывает")
            self.base_height = 0  # навесной шкаф без цоколя

        internal_h = self.height - self.base_height - 2 * T

        # Намерение по дверцам (до расчёта зоны ящиков).
        # ПРАВИЛО: над ящиками дверца НЕ ставится автоматически —
        # только если пользователь сам включил её в настройках секции.
        door_intent_was_auto = self.door_per_section is None
        if self.door_per_section is None:
            door_intent = [
                self.product_type not in ("shelving", "wardrobe_system")
                and (self.drawers_per_section[i] if i < len(
                    self.drawers_per_section) else 0) == 0
                for i in range(self.sections)
            ]
        else:
            if len(self.door_per_section) != self.sections:
                raise ValueError("door_per_section должен совпадать с секциями")
            door_intent = list(self.door_per_section)

        # Зона ящиков: авто. Если у секции нет ни дверцы, ни полок —
        # ящики ЗАПОЛНЯЮТ секцию целиком (без пустот); иначе N×DRAWER_FRONT_H.
        if not self.drawer_zone_per_section:
            self.drawer_zone_per_section = [0] * self.sections
        if len(self.drawer_zone_per_section) != self.sections:
            raise ValueError("drawer_zone_per_section должен совпадать с секциями")
        # Индивидуальные высоты ящиков: нормализуем под число секций/ящиков
        if not self.drawer_heights_per_section:
            self.drawer_heights_per_section = [[] for _ in range(self.sections)]
        if len(self.drawer_heights_per_section) != self.sections:
            raise ValueError(
                "drawer_heights_per_section должен совпадать с секциями")
        # Позиция ящиков в секции (низ/верх)
        if not self.drawers_on_top_per_section:
            self.drawers_on_top_per_section = [False] * self.sections
        if len(self.drawers_on_top_per_section) != self.sections:
            raise ValueError(
                "drawers_on_top_per_section должен совпадать с секциями")

        for i in range(self.sections):
            n = self.drawers_per_section[i]
            heights = self.drawer_heights_per_section[i]
            if n == 0:
                self.drawer_zone_per_section[i] = 0
                self.drawer_heights_per_section[i] = []
                continue
            # ПРАВИЛО: дверца и ящики уживаются в одной секции.
            # Если пользователь хочет дверцу — под неё резервируется
            # место, ящики ужимаются (а не выгоняют дверцу).
            room_for_drawers = internal_h - (
                MIN_DOOR_H + 2 * DOOR_GAP if door_intent[i] else 0)
            # Ящики физически не влезают под дверцу — секция слишком
            # низкая. Тогда ящики главнее, дверцу снимаем (не молча:
            # пользователь увидит предупреждение в collect_warnings).
            if room_for_drawers < n * DRAWER_BOX_H:
                door_intent[i] = False
                room_for_drawers = internal_h
            if heights and len(heights) == n and all(h > 0 for h in heights):
                # Пользователь задал каждую высоту сам — уважаем,
                # только ограничиваем минимумом корпуса ящика
                heights = [max(h, DRAWER_BOX_H) for h in heights]
                total = sum(heights)
                # Не вылезаем за доступную зону (с учётом дверцы)
                if total > room_for_drawers:
                    k = room_for_drawers / total
                    heights = [max(DRAWER_BOX_H, int(h * k)) for h in heights]
                    rest = room_for_drawers - sum(heights)
                    if rest > 0:
                        heights[-1] += rest
                self.drawer_heights_per_section[i] = heights
                self.drawer_zone_per_section[i] = sum(heights)
                continue
            self.drawer_heights_per_section[i] = []
            explicit = self.drawer_zone_per_section[i]
            if explicit:
                dz = explicit
            elif not door_intent[i] and self.shelves_per_section[i] == 0:
                dz = internal_h                 # только ящики — на всю секцию
            else:
                dz = n * DRAWER_FRONT_H
            dz = min(dz, room_for_drawers)
            dz = max(dz, n * DRAWER_BOX_H)
            self.drawer_zone_per_section[i] = dz
            # Равные высоты: ящики растягиваются по зоне без пустот
            base_h = dz // n
            heights = [base_h] * n
            heights[-1] += dz - base_h * n
            self.drawer_heights_per_section[i] = heights

        # Финал дверц: намерение пользователя сохранено — зона под
        # дверцу зарезервирована выше, поэтому дверца не пропадает
        self.door_per_section = list(door_intent)
        # Штанги — только там, где вешают одежду
        if self.rods and self.product_type not in ("wardrobe", "wardrobe_system"):
            raise ValueError("Штанга ставится только в шкаф или гардеробную")
        # Стеллаж и гардеробная: по умолчанию открытые, но пользователь
        # вправе закрыть отдельные секции — тренд «открытые + глухие»
        if self.product_type in ("shelving", "wardrobe_system") \
                and door_intent_was_auto:
            self.door_per_section = [False] * self.sections
        # Высота проёма ниши по секциям (0 = на всю высоту)
        if not self.niche_height_per_section:
            self.niche_height_per_section = [0] * self.sections
        if len(self.niche_height_per_section) != self.sections:
            raise ValueError(
                "niche_height_per_section должен совпадать с секциями")

        # Ниши: валидные индексы. Ящиков и штанг в нише нет никогда.
        # Полки и дверца остаются, ЕСЛИ над проёмом есть антресоль.
        for idx in self.niche_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Ниша: секции {idx} не существует")
            self.drawers_per_section[idx] = 0
            self.drawer_zone_per_section[idx] = 0
            self.drawer_heights_per_section[idx] = []
            self.drawers_on_top_per_section[idx] = False
            nh = self.niche_height_per_section[idx]
            mezz = internal_h - nh - T if nh else 0
            if nh and mezz >= MIN_MEZZANINE_H:
                # Антресоль над техникой: обычная секция с полками
                self.niche_height_per_section[idx] = nh
                if self.shelves_per_section[idx] == 0:
                    self.shelves_per_section[idx] = 1
            else:
                # Проём на всю высоту — наполнения быть не может
                self.niche_height_per_section[idx] = 0
                self.shelves_per_section[idx] = 0
                self.door_per_section[idx] = False
        if self.niche_sections:
            self.rods = [r for r in self.rods
                         if r.section not in self.niche_sections]
        # Секции под мойку: без полок и ящиков (правило), дверца остаётся
        for idx in self.sink_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Мойка: секции {idx} не существует")
            self.shelves_per_section[idx] = 0
            self.drawers_per_section[idx] = 0
            self.drawer_zone_per_section[idx] = 0
            self.drawer_heights_per_section[idx] = []
            self.drawers_on_top_per_section[idx] = False
        # Равные секции длинного шкафа не должны превышать длину листа
        if self.section_widths is None and \
                self.usable_width() / self.sections > MAX_SECTION_WIDTH:
            raise ValueError(
                f"Секции получаются шире {MAX_SECTION_WIDTH}мм — добавь секции"
            )
        # Подстолешничные секции: техника занимает секцию целиком,
        # полок/ящиков/дверей там нет — но столешница сверху остаётся
        for idx in self.undercounter_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Подстолешничная секция {idx} не существует")
            self.shelves_per_section[idx] = 0
            self.drawers_per_section[idx] = 0
            self.drawer_zone_per_section[idx] = 0
            self.drawer_heights_per_section[idx] = []
            self.door_per_section[idx] = False
        # Секции со встроенной вытяжкой: только навесные шкафы.
        # Полки остаются, но живут ВЫШЕ корпуса вытяжки
        for idx in self.hood_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Секция вытяжки {idx} не существует")
            if self.product_type != "kitchen_wall":
                raise ValueError("Вытяжка встраивается в навесной шкаф")
            self.drawers_per_section[idx] = 0
            self.drawer_zone_per_section[idx] = 0
            self.drawer_heights_per_section[idx] = []
            # Над вытяжкой мало места — фасад ставим только если влезает
            internal_free = internal_h - self.hood_height
            if internal_free < MIN_DOOR_H:
                self.door_per_section[idx] = False
                self.shelves_per_section[idx] = 0

        # Наполнение секций: проверяем каталог и пригодность секции
        if not self.accessories_per_section:
            self.accessories_per_section = [[] for _ in range(self.sections)]
        if len(self.accessories_per_section) != self.sections:
            raise ValueError(
                "accessories_per_section должен совпадать с секциями")
        widths = _section_widths(self)
        for i, ids in enumerate(self.accessories_per_section):
            if not ids:
                continue
            # В нишах и секциях-мойках наполнения нет
            if i in self.niche_sections:
                self.accessories_per_section[i] = []
                continue
            kept: list[str] = []
            for aid in dict.fromkeys(ids):   # без дублей, порядок сохраняем
                acc = get_accessory(aid)
                if self.product_type not in acc.product_types:
                    raise ValueError(
                        f"«{acc.name}» не ставится в {self.product_type}")
                if not acc.min_width <= widths[i] <= acc.max_width:
                    raise ValueError(
                        f"Секция {i + 1}: «{acc.name}» требует ширину "
                        f"{acc.min_width}-{acc.max_width}мм, "
                        f"а секция {widths[i]}мм"
                    )
                if acc.min_height and internal_h < acc.min_height:
                    raise ValueError(
                        f"«{acc.name}» требует высоту секции от "
                        f"{acc.min_height}мм"
                    )
                if acc.needs_drawer and self.drawers_per_section[i] == 0:
                    raise ValueError(
                        f"«{acc.name}» ставится внутрь ящика — "
                        f"добавь ящик в секцию {i + 1}"
                    )
                kept.append(aid)
            self.accessories_per_section[i] = kept
        # --- Гардеробная: глубина секций, подсветка полок, открытые ящики ---
        # Глубина секции не может быть больше габарита: p.depth — это
        # общий габарит изделия, секция либо равна ему, либо мельче
        if not self.depth_per_section:
            self.depth_per_section = [self.depth] * self.sections
        if len(self.depth_per_section) != self.sections:
            raise ValueError("depth_per_section должен совпадать с секциями")
        for i, d in enumerate(self.depth_per_section):
            if d > self.depth:
                raise ValueError(
                    f"Секция {i + 1}: глубина {d}мм больше габарита "
                    f"{self.depth}мм — увеличь глубину изделия"
                )
            if d < 200:
                raise ValueError(f"Секция {i + 1}: глубина меньше 200мм")
        if not self.led_shelves_per_section:
            self.led_shelves_per_section = [False] * self.sections
        if len(self.led_shelves_per_section) != self.sections:
            raise ValueError(
                "led_shelves_per_section должен совпадать с секциями")
        if not self.open_drawers_per_section:
            self.open_drawers_per_section = [False] * self.sections
        if len(self.open_drawers_per_section) != self.sections:
            raise ValueError(
                "open_drawers_per_section должен совпадать с секциями")

        # --- Блок 3: открывание по секциям, радиусные полки, столешница ---
        if self.open_kind_per_section is not None:
            if len(self.open_kind_per_section) != self.sections:
                raise ValueError(
                    "open_kind_per_section должен совпадать с секциями")
        # --- ПРАВИЛО ЗОН ОТКРЫВАНИЯ (стандарт производства) ---
        # Купе: только на всё изделие и только там, где его ставят
        if self.open_kind == "sliding" \
                and self.product_type not in SLIDING_TYPES:
            raise ValueError(
                "Двери-купе ставятся на шкаф, гардеробную, тумбу или "
                "стеллаж — на кухне рельсы забиваются, купе не делают"
            )
        if self.open_kind_per_section \
                and "sliding" in self.open_kind_per_section:
            raise ValueError(
                "Купе закрывает ВЕСЬ корпус общими полотнами — "
                "выбери его для всего изделия, а не для секции"
            )
        # Вверх — только верхняя зона, вниз — только нижняя.
        # Навесной шкаф весь «верхний», низкая тумба вся «нижняя»,
        # у высокой мебели судим по дверной зоне КАЖДОЙ секции.
        mid = self.height / 2
        for i in range(self.sections):
            kind = (self.open_kind_per_section[i]
                    if self.open_kind_per_section else self.open_kind)
            if kind not in ("lift", "drop"):
                continue
            if not self.door_per_section[i]:
                continue
            dz = self.drawer_zone_per_section[i]
            on_top = self.drawers_on_top_per_section[i]
            zone_lo = self.base_height + T + (0 if on_top else dz)
            zone_hi = zone_lo + (internal_h - dz)
            if kind == "lift":
                if self.product_type == "kitchen_wall":
                    continue    # навесной — весь в верхней зоне
                if zone_lo < mid:
                    raise ValueError(
                        f"Секция {i + 1}: подъёмный фасад (вверх) ставится "
                        "только в ВЕРХНЕЙ части мебели — навесной шкаф или "
                        "зона выше середины корпуса. Ниже — распашной "
                        "или откидной вниз"
                    )
            else:  # drop
                if self.product_type == "kitchen_wall":
                    raise ValueError(
                        "Откидной вниз на навесном шкафу не ставят — "
                        "открытый фасад повиснет на уровне лица. "
                        "Для навесных — распашной или подъёмный вверх"
                    )
                if self.height > LOW_FURNITURE_H and zone_hi > mid:
                    raise ValueError(
                        f"Секция {i + 1}: откидной фасад (вниз) ставится "
                        "только в НИЖНЕЙ части мебели (секретер, барная "
                        "секция). Выше середины — распашной или подъёмный"
                    )
        # КАРГО: узкая секция целиком — выкатной модуль. Полок,
        # ящиков и обычной дверцы там нет: фасад едет вместе с
        # корзинами. Ширина ограничена реальными механизмами.
        widths_now = _section_widths(self)
        for idx in self.cargo_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Карго: секции {idx} не существует")
            w = widths_now[idx]
            if not CARGO_MIN_W <= w <= CARGO_MAX_W:
                raise ValueError(
                    f"Секция {idx + 1}: карго делают шириной "
                    f"{CARGO_MIN_W}-{CARGO_MAX_W}мм (стандарт "
                    f"{'/'.join(map(str, CARGO_WIDTHS))}), а секция {w}мм"
                )
            if self.product_type == "kitchen_wall":
                raise ValueError(
                    "Карго ставят в НАПОЛЬНЫЙ модуль — выкатывать "
                    "тяжёлый модуль над головой нельзя"
                )
            self.shelves_per_section[idx] = 0
            self.drawers_per_section[idx] = 0
            self.drawer_zone_per_section[idx] = 0
            self.drawer_heights_per_section[idx] = []
            self.door_per_section[idx] = False   # фасад едет с карго
            self.accessories_per_section[idx] = []

        # Гнутый фасад: только там, где есть дверца, и в пределах
        # возможностей пресс-формы
        widths_c = _section_widths(self)
        for idx in self.curved_facade_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Гнутый фасад: секции {idx} нет")
            if widths_c[idx] > CURVED_MAX_W:
                raise ValueError(
                    f"Секция {idx + 1}: гнутый фасад делают шириной до "
                    f"{CURVED_MAX_W}мм — пресс-форма больше не берёт"
                )
            if self.facade_kind in FRAME_KINDS:
                raise ValueError(
                    "Рамочный фасад не гнут: рамка из брусков не встаёт "
                    "на радиус. Выбери глухой, витрину или зеркало"
                )
        # Портал ставят только над встроенной вытяжкой
        if self.hood_portal and not self.hood_sections:
            raise ValueError(
                "Портал строится ВОКРУГ вытяжки — включи секцию "
                "со встроенной вытяжкой"
            )
        # Разделители полотна — только у купе
        if self.sliding_dividers and self.open_kind != "sliding":
            raise ValueError(
                "Профили-разделители делят полотно КУПЕ — "
                "для распашных дверей их не делают"
            )

        # Радиусная угловая полка — ОТКРЫТЫЙ модуль: дверца на
        # скруглённый торец не вешается, поэтому снимаем её сами
        for idx in self.corner_shelf_sections:
            if not 0 <= idx < self.sections:
                raise ValueError(f"Радиусная полка: секции {idx} нет")
            self.door_per_section[idx] = False
            if self.shelves_per_section[idx] == 0:
                self.shelves_per_section[idx] = 2
        if self.countertop_material is not None:
            ct = get_material(self.countertop_material)
            if ct.type is MaterialType.HDF:
                raise ValueError("ХДФ не годится для столешницы")

        # Корпус — только ЛДСП (МДФ в корпус не пускают: дорого и тяжело)
        if get_material(self.body_material).type is not MaterialType.LDSP:
            raise ValueError(
                f"Материал '{self.body_material}' не подходит для корпуса")
        facade_mat = get_material(self.facade_material)
        if facade_mat.type not in (MaterialType.LDSP, MaterialType.MDF):
            raise ValueError(
                f"Материал '{self.facade_material}' не подходит для фасадов")
        # ПРАВИЛО ПРОИЗВОДСТВА: рамочный фасад из ЛДСП не делают —
        # кромка не держит фрезеровку паза под филёнку. Только МДФ.
        if self.facade_kind in FRAME_KINDS \
                and facade_mat.type is not MaterialType.MDF:
            raise ValueError(
                "Рамочный фасад делают только из МДФ — выбери МДФ "
                "в декоре фасадов (из ЛДСП фрезеровка паза не держится)"
            )
        return self


# Производственные параметры цеха применяются при импорте: технолог
# правит их в дашборде, формулы ниже читают уже новые значения
def _load_production_settings() -> None:
    from core.models.settings import reload_settings
    reload_settings()


_load_production_settings()

DOUBLE_DOOR_MIN = 600  # секция шире — дверца двустворчатая (2 створки)


def _even_gaps(free_h: float, count: int) -> list[int]:
    """Просветы между полками: ЦЕЛЫЕ миллиметры, сумма точная.

    Дробные просветы («380.8») в чертеже превращаются в 381+381+...
    и цепочка перестаёт сходиться с габаритом. Остаток от деления
    раздаётся по миллиметру нижним ярусам. Живёт здесь, а не в
    геометрии: по этим же просветам door_layout режет подъёмные
    фасады по проёмам — полки и фасады обязаны совпасть.
    """
    total = int(free_h) - count * T
    n = count + 1
    base = total // n
    gaps = [base] * n
    for i in range(total - base * n):
        gaps[i] += 1
    return gaps


class DoorSlot(BaseModel):
    """Створка двери: позиция, ширина, петли, вертикальная зона."""

    x: int          # левый край створки, мм от левого края шкафа
    width: int
    hinge: str      # "left" | "right" — петли на этой стороне (на стойке)
    y: int          # низ створки, мм от пола
    height: int
    section: int    # к какой секции относится


def _runs_excluding(p: "WardrobeParams", skip: set[int]) -> list[list[int]]:
    """Непрерывные блоки секций, кроме перечисленных."""
    runs: list[list[int]] = []
    current: list[int] = []
    for i in range(p.sections):
        if i in skip:
            if current:
                runs.append(current)
                current = []
        else:
            current.append(i)
    if current:
        runs.append(current)
    return runs


def full_niches(p: "WardrobeParams") -> set[int]:
    """Ниши НА ВСЮ высоту секции (без антресоли сверху).

    Секция с антресолью корпус не разрывает: у неё есть дно
    антресоли и крыша — шкаф «проглатывает» технику целиком.
    """
    return {i for i in p.niche_sections
            if not p.niche_height_per_section[i]}


def section_runs(p: "WardrobeParams") -> list[list[int]]:
    """Блоки для дна, крыши и задника.

    Разрывается на сквозных нишах (плита, высокий холодильник без
    антресоли) и на подстолешничных (посудомойка, стиралка).
    Ниша С АНТРЕСОЛЬЮ блок НЕ разрывает — сверху идёт крыша.
    """
    return _runs_excluding(
        p, full_niches(p) | set(p.undercounter_sections))


def countertop_runs(p: "WardrobeParams") -> list[list[int]]:
    """Блоки для СТОЛЕШНИЦЫ.

    Правило мебельщика: над плитой столешницы нет (вырез под
    варочную панель делается отдельно), а над посудомойкой и
    стиральной машиной столешница ИДЁТ СПЛОШНЯКОМ — техника
    задвигается под неё. Поэтому подстолешничные ниши столешницу
    НЕ разрывают.
    """
    return _runs_excluding(p, set(p.niche_sections))


def countertop_cuts(p: "WardrobeParams") -> dict[int, int]:
    """Нахлёст столешницы на кромку прибора по секциям, мм.

    Столешница заходит на край плиты, закрывая щель — иначе между
    ними видна дыра. Возвращает {секция: нахлёст с каждой стороны}.
    """
    return {i: COUNTERTOP_OVER_STOVE for i in p.niche_sections}


def section_x_positions(p: "WardrobeParams", widths: list[int]) -> list[int]:
    """X левого края внутренней области каждой секции (после бока/перегородок)."""
    xs: list[int] = []
    cursor = T
    for i, w in enumerate(widths):
        xs.append(cursor)
        cursor += w + T  # + перегородка
    return xs


def facade_span(p: "WardrobeParams", widths: list[int],
                i: int) -> tuple[int, int]:
    """Границы НАКЛАДНОГО фасада секции: (левый край, ширина).

    Фасад перекрывает свою стойку до стыка с соседним фасадом.
    Формула ОДНА для дверей и для карго — иначе фасады налезают друг
    на друга (самопроверка ловит это как «детали слипаются»).
    """
    xs = section_x_positions(p, widths)
    left = DOOR_GAP if i == 0 else (xs[i] - T + DOOR_GAP)
    right = (p.width - DOOR_GAP) if i == p.sections - 1 \
        else (xs[i] + widths[i] + DOOR_GAP)
    return int(left), int(right - left)


def door_layout(p: "WardrobeParams", widths: list[int]) -> list[DoorSlot]:
    """Двери ПО СЕКЦИЯМ — каждая секция полностью независима.

    Правила (по требованию):
    - дверца принадлежит ТОЛЬКО своей секции, её размер не зависит
      от соседей;
    - дверца закрывает ВЕРХНЮЮ зону секции (над ящиками этой секции);
    - широкая секция (>600мм) получает двустворку;
    - петли крепятся к стойкам (бок/перегородка) секции.
    """
    xs = section_x_positions(p, widths)
    internal_h = p.height - p.base_height - 2 * T
    slots: list[DoorSlot] = []
    # --- КУПЕ: полотна на весь корпус, секции не при чём ---
    # Полотна едут по общим рельсам в двух плоскостях и перекрываются
    # на SLIDING_OVERLAP. Число полотен — минимум, при котором полотно
    # не шире SLIDING_MAX_LEAF (и не меньше двух: одному ехать некуда).
    if p.open_kind == "sliding":
        if not any(p.door_per_section):
            return []
        opening = p.width - 2 * T
        n = max(2, -(-opening // SLIDING_MAX_LEAF))
        leaf_w = (opening + (n - 1) * SLIDING_OVERLAP) // n
        y = p.base_height + T
        x = T
        for k in range(n):
            slots.append(DoorSlot(
                x=int(x), width=int(leaf_w),
                # hinge хранит ПЛОСКОСТЬ полотна: чередуем перед/зад,
                # чтобы соседние полотна разъезжались друг за друга
                hinge="front" if k % 2 == 0 else "back",
                y=y, height=internal_h, section=k,
            ))
            x += leaf_w - SLIDING_OVERLAP
        return slots
    for i in range(p.sections):
        if not p.door_per_section[i]:
            continue
        dz = p.drawer_zone_per_section[i]           # зона ящиков секции
        on_top = p.drawers_on_top_per_section[i]    # ящики сверху?
        # Низ секции могут занимать техника (проём с антресолью) или
        # встроенная вытяжка — дверца начинается НАД ними, иначе
        # закрыла бы собой холодильник
        nh = p.niche_height_per_section[i]
        below = (nh + T if nh else 0) \
            + (p.hood_height if i in p.hood_sections else 0)
        # Дверца занимает свободную зону: над ящиками (обычно)
        # или ПОД ними, если ящики подняты наверх
        y = p.base_height + T + below + DOOR_GAP + (0 if on_top else dz)
        h = internal_h - dz - below - 2 * DOOR_GAP
        if h < MIN_DOOR_H:
            continue
        # Границы секции: общая формула накладного фасада
        left, span = facade_span(p, widths, i)
        # ПОДЪЁМНЫЙ фасад — всегда ОДНА створка на всю ширину секции:
        # Aventos держит фасады до ~1800мм, и делить его на «створки
        # по 650» нельзя — предел 650 существует для ПЕТЕЛЬ распашной
        # двери, у подъёмника нагрузка ложится на два боковых рычага.
        # Раньше широкая lift-секция получала двустворку и в 3D
        # выглядела как распашные двери, открытые в стороны.
        if _open_kind_of(p, i) == "drop":
            # Откидной вниз (секретер/бар): ОДИН цельный фасад на
            # зону — открытый, он ложится горизонтально и служит
            # столиком, делить его на створки бессмысленно
            slots.append(DoorSlot(x=left, width=span, hinge="left",
                                  y=y, height=h, section=i))
            continue
        if _open_kind_of(p, i) == "lift":
            # КАЖДОМУ ПРОЁМУ — СВОЙ ФАСАД (референс Blum): секция с
            # полкой получает два независимых подъёмника, с двумя
            # полками — три. Границы фасадов — середины полок, зазор
            # между соседними 2+2мм. Так и делают на производстве:
            # фасад перекрывает свою полку до половины её толщины.
            count = p.shelves_per_section[i]
            free_h = internal_h - dz - below - (T if dz else 0)
            bounds: list[float] = [y]
            if count > 0 and free_h > 0:
                gaps = _even_gaps(free_h, count)
                zone_y = p.base_height + T + below + (
                    0 if on_top else dz + (T if dz else 0))
                shelf_bottom = zone_y
                for k in range(count):
                    shelf_bottom += gaps[k] + (T if k > 0 else 0)
                    bounds.append(shelf_bottom + T / 2)  # середина полки
            bounds.append(y + h)
            # Проём мельче минимальной дверцы — фасады сливаем обратно
            # в один: дробить дальше нет смысла
            pieces = list(zip(bounds, bounds[1:]))
            fits = all(
                (b1 - (DOOR_GAP if k else 0))
                - (b0 + (DOOR_GAP if k < len(pieces) - 1 else 0))
                >= MIN_DOOR_H
                for k, (b0, b1) in enumerate(pieces))
            if not fits:
                pieces = [(y, y + h)]
            for k, (b0, b1) in enumerate(pieces):
                fy = b0 + (DOOR_GAP if k > 0 else 0)
                ft = b1 - (DOOR_GAP if k < len(pieces) - 1 else 0)
                slots.append(DoorSlot(
                    x=left, width=span, hinge="left",
                    y=int(round(fy)), height=int(round(ft - fy)),
                    section=i,
                ))
            continue
        # ПРАВИЛО СИММЕТРИИ (распашные): число створок — минимум, при
        # котором створка не шире STD_MAX_DOOR_WIDTH; все створки
        # секции МАКСИМАЛЬНО РАВНОЙ ширины (разница ≤ пары мм).
        leaves = max(1, -(-(span) // (STD_MAX_DOOR_WIDTH + DOOR_GAP)))
        if leaves == 1:
            # Одностворка: петли со стороны, ближней к краю шкафа
            hinge = "left" if xs[i] < p.width / 2 else "right"
            slots.append(DoorSlot(x=left, width=span, hinge=hinge,
                                  y=y, height=h, section=i))
            continue
        inner = span - (leaves - 1) * DOOR_GAP
        base_w = inner // leaves
        extra = inner - base_w * leaves  # остаток размазываем по первым
        x = left
        for k in range(leaves):
            w = base_w + (1 if k < extra else 0)
            # Петли чередуются: крайние створки открываются наружу
            hinge = "left" if k < leaves / 2 else "right"
            slots.append(DoorSlot(x=x, width=w, hinge=hinge,
                                  y=y, height=h, section=i))
            x += w + DOOR_GAP
    return slots


def _split_length(total: int, max_len: int = MAX_PANEL_LEN) -> list[int]:
    """Разрезать длинную деталь на минимум равных частей ≤ max_len.

    Так конструктор сам «добавляет материал», когда мебель длиннее
    листа: крыша/дно/столешница просто идут из нескольких кусков,
    стыки — на перегородках/опорах.
    """
    if total <= max_len:
        return [total]
    parts = -(-total // max_len)  # ceil
    base = total // parts
    lens = [base] * parts
    lens[-1] += total - base * parts
    return lens


MIN_FRAME_DOOR = 2 * FRAME_W + 120  # уже — рамка съест весь фасад


def _open_kind_of(p: "WardrobeParams", section: int) -> str:
    """Механизм открывания КОНКРЕТНОЙ секции.

    В одном ряду механизмы разные: над вытяжкой подъёмный, рядом
    распашные. Общий open_kind остаётся значением по умолчанию.
    """
    per = p.open_kind_per_section
    if per and 0 <= section < len(per):
        return per[section]
    return p.open_kind


def _frame_fits(slots: list[DoorSlot]) -> bool:
    """Влезает ли рамка в самый узкий фасад.

    Две стойки по 80мм на фасаде 250мм оставят просвет 90мм —
    это уже не филёнка, а щель. Тогда фасад режем цельным.
    """
    return all(s.width >= MIN_FRAME_DOOR and s.height >= MIN_FRAME_DOOR
               for s in slots)


# Насколько гнутая планка длиннее прямой того же пролёта.
# Дугу гнут на шаблоне, поэтому в погонаж идёт её РАЗВЁРНУТАЯ длина
ARC_FACTOR = 1.18


def _grid_length(grid: "GlassGrid", w: int, h: int) -> float:
    """Погонаж раскладки витража на ОДИН фасад, мм.

    Переплёт — это планки: прямые режутся по длине, гнутые гнутся на
    шаблоне и расходуют больше материала. Считаем по рисунку, иначе
    классический витраж с дугами уйдёт в смету по цене прямой сетки.
    """
    # Прямая сетка есть в любом рисунке (cols/rows)
    length = float((grid.cols - 1) * h + (grid.rows - 1) * w)
    style = grid.style
    if style == "arch":
        # Полуокружность радиуса w/2 сверху
        length += 3.1416 * w / 2
    elif style == "gothic":
        # Стрельчатая арка: две встречные дуги, каждая ~0.62 высоты
        length += 2 * 0.62 * h * ARC_FACTOR
    elif style == "hourglass":
        # Две встречные дуги во всю высоту фасада
        length += 2 * h * ARC_FACTOR
    elif style == "cross_arcs":
        # Четыре дуги от середин сторон — ромб из дуг
        diag = (w * w / 4 + h * h / 4) ** 0.5
        length += 4 * diag * ARC_FACTOR
    elif style == "diamond":
        # Сетка под 45° с шагом в треть меньшей стороны
        step = min(w, h) / 3
        length += 2 * (w * h) / step * 1.41
    return length


def collect_warnings(p: "WardrobeParams") -> list[str]:
    """Проверка проекта по правилам мебелестроения.

    Не запрещаем (пользователь волен), но честно предупреждаем —
    как сделал бы опытный мастер.
    """
    warnings: list[str] = []
    widths = _section_widths(p)

    # Двери шире стандарта: у распашных предел по петлям 650мм,
    # у подъёмных — по рычагам механизма ~1800мм (Aventos)
    for slot in door_layout(p, widths):
        lifted = _open_kind_of(p, slot.section) == "lift"
        if lifted and slot.width > STD_MAX_LIFT_WIDTH:
            warnings.append(
                f"Подъёмный фасад {slot.width}мм шире "
                f"{STD_MAX_LIFT_WIDTH}мм — механизм не удержит. "
                "Раздели секцию."
            )
            break
        if not lifted and slot.width > STD_MAX_DOOR_WIDTH:
            warnings.append(
                f"Дверь {slot.width}мм шире {STD_MAX_DOOR_WIDTH}мм — тяжёлая, "
                "петли быстро разболтаются. Добавь дверей или секций."
            )
            break
    # Полки 16мм провисают на длинных пролётах
    for i, (w, shelves) in enumerate(zip(widths, p.shelves_per_section)):
        if shelves > 0 and w > STD_MAX_SHELF_SPAN:
            warnings.append(
                f"Секция {i + 1}: полка {w}мм длиннее {STD_MAX_SHELF_SPAN}мм — "
                "провиснет под нагрузкой. Сузь секцию или добавь перегородку."
            )
    # Штанге нужна глубина под плечики — считаем по СВОЕЙ секции:
    # в гардеробной секции разной глубины, и мелкая под штангу не годится
    depths = _section_depths(p)
    for sec in sorted({r.section for r in p.rods}):
        if depths[sec] < STD_MIN_ROD_DEPTH:
            warnings.append(
                f"Секция {sec + 1}: глубина {depths[sec]}мм мала для штанги — "
                f"плечики требуют минимум {STD_MIN_ROD_DEPTH}мм."
            )
    # --- Стандарты гардеробной: сколько места нужно одежде ---
    bottom = p.base_height + T
    for sec in sorted({r.section for r in p.rods}):
        ys = sorted(r.y for r in p.rods if r.section == sec and r.y is not None)
        if not ys:
            continue
        # Под самой нижней штангой должна помещаться хотя бы короткая одежда
        if ys[0] - bottom < WARDROBE_SHORT_MIN:
            warnings.append(
                f"Секция {sec + 1}: под нижней штангой {ys[0] - bottom}мм — "
                f"короткой одежде нужно от {WARDROBE_SHORT_MIN}мм, "
                f"длинной от {WARDROBE_LONG_H}мм."
            )
        # Между двумя штангами в одной секции — тоже одежда, а не воздух
        for a, b in zip(ys, ys[1:]):
            if b - a < WARDROBE_SHORT_MIN:
                warnings.append(
                    f"Секция {sec + 1}: между штангами {b - a}мм — "
                    f"рубашки требуют от {WARDROBE_SHORT_MIN}мм "
                    f"(норма {WARDROBE_SHORT_MIN}-{WARDROBE_SHORT_MAX}мм)."
                )
                break
        # Антресоль над верхней штангой: ниже 500мм в неё ничего не кладут
        top_free = p.height - T - ys[-1]
        if 0 < top_free < WARDROBE_MEZZ_MIN:
            warnings.append(
                f"Секция {sec + 1}: над верхней штангой {top_free}мм — "
                f"антресоль работает от {WARDROBE_MEZZ_MIN}мм."
            )
    # Широкие ящики клинят направляющие
    for i, (w, n) in enumerate(zip(widths, p.drawers_per_section)):
        if n > 0 and w > STD_MAX_DRAWER_WIDTH:
            warnings.append(
                f"Секция {i + 1}: ящик {w}мм шире {STD_MAX_DRAWER_WIDTH}мм — "
                "направляющие будут клинить. Сузь секцию."
            )
    # Дверца не поместилась вместе с ящиками — секция слишком низкая
    internal_h = p.height - p.base_height - 2 * T
    for i, n in enumerate(p.drawers_per_section):
        if n > 0 and not p.door_per_section[i] and \
                internal_h - n * DRAWER_BOX_H < MIN_DOOR_H + 2 * DOOR_GAP:
            warnings.append(
                f"Секция {i + 1}: {n} ящик(ов) занимают всю высоту — "
                f"на дверцу нужно ещё {MIN_DOOR_H}мм. Убавь ящики "
                "или подними высоту мебели."
            )
    # Рамка не влезла в узкий фасад — честно говорим, что фасад
    # уйдёт в раскрой цельным, а не «пятью деталями»
    slots = door_layout(p, widths)
    if p.facade_kind in FRAME_KINDS and slots and not _frame_fits(slots):
        warnings.append(
            f"Рамочный фасад требует створку от {MIN_FRAME_DOOR}мм "
            f"(рамка {FRAME_W}мм с каждой стороны) — узкие фасады "
            "посчитаны цельными. Расширь секцию."
        )
    # Низкий цоколь у напольной кухни
    if p.product_type == "kitchen_base" and 0 < p.base_height < STD_MIN_BASE:
        warnings.append(
            f"Цоколь {p.base_height}мм ниже {STD_MIN_BASE}мм — стандартные "
            "кухонные ножки не встанут."
        )
    return warnings


def _section_depths(p: "WardrobeParams") -> list[int]:
    """Глубины секций: индивидуальные или общая глубина изделия."""
    if p.depth_per_section and len(p.depth_per_section) == p.sections:
        return list(p.depth_per_section)
    return [p.depth] * p.sections


def _section_widths(p: "WardrobeParams") -> list[int]:
    """Ширины секций: индивидуальные или поровну."""
    if p.section_widths is not None:
        return list(p.section_widths)
    usable = p.usable_width()
    base = usable // p.sections
    widths = [base] * p.sections
    # Остаток от деления отдаём последней секции, чтобы сумма сошлась
    widths[-1] += usable - base * p.sections
    return widths


def build_wardrobe(p: WardrobeParams) -> Product:
    """Собирает полную деталировку шкафа из параметров."""
    panels: list[Panel] = []
    fittings: list[Fitting] = []

    internal_width = p.width - 2 * T
    internal_height = p.height - p.base_height - 2 * T  # между дном и крышей
    body = get_material(p.body_material)     # материал корпуса
    facade = get_material(p.facade_material)  # материал фасадов

    # Глубина каждой секции: в гардеробной соседние секции бывают
    # разной глубины, поэтому полки и горизонтали режутся по СВОЕЙ
    # секции, а не по общему габариту
    depths = _section_depths(p)
    shelf_depths = [d - SHELF_SETBACK for d in depths]
    shelf_depth = p.depth - SHELF_SETBACK   # общий (совместимость)

    # --- Корпус ---
    # Бока: передний торец видимый (0.4), нижний/верхний скрыты.
    # Крайние секции разной глубины — бока тоже разные детали
    if depths[0] == depths[-1]:
        panels.append(Panel(
            name="Бок",
            length=p.height,
            width=depths[0],
            material=body,
            edges=Edges(length_1=EdgeType.THIN),  # передний торец
            quantity=2,
        ))
    else:
        for label, d in (("Бок левый", depths[0]), ("Бок правый", depths[-1])):
            panels.append(Panel(
                name=label, length=p.height, width=d, material=body,
                edges=Edges(length_1=EdgeType.THIN), quantity=1,
            ))
    widths_pre = _section_widths(p)
    runs = section_runs(p)
    # Ширина непрерывного блока (между нишами), включая его перегородки
    run_width = lambda run: sum(widths_pre[i] for i in run) + T * (len(run) - 1)
    # Глубина блока — по самой глубокой его секции: крыша/дно
    # накрывают весь блок целиком
    run_depth = lambda run: max(depths[i] for i in run)

    # Крыша, дно и цоколь — только в блоках без ниш: техника в нише
    # проходит на всю высоту (плита/холодильник), крыша её не накрывает
    for run in runs:
        for part_len in _split_length(run_width(run)):
            panels.append(Panel(
                name="Крыша",
                length=part_len,
                width=run_depth(run),
                material=body,
                edges=Edges(length_1=EdgeType.THIN),
                quantity=1,
            ))
    for run in runs:
        for part_len in _split_length(run_width(run)):
            panels.append(Panel(
                name="Дно",
                length=part_len,
                width=run_depth(run),
                material=body,
                edges=Edges(length_1=EdgeType.THIN),
                quantity=1,
            ))
        if p.base_height > 0:
            for part_len in _split_length(run_width(run)):
                panels.append(Panel(
                    name="Цоколь",
                    length=part_len,
                    width=p.base_height,
                    material=body,
                    edges=Edges(length_1=EdgeType.THIN),
                    quantity=1,
                ))
    # Перегородки между секциями. Стойка между секциями разной
    # глубины делается по БОЛЕЕ глубокой — иначе мелкая полка
    # соседа окажется без опоры
    if p.sections > 1:
        by_depth: dict[int, int] = {}
        for i in range(p.sections - 1):
            d = max(shelf_depths[i], shelf_depths[i + 1])
            by_depth[d] = by_depth.get(d, 0) + 1
        for d, qty in by_depth.items():
            panels.append(Panel(
                name="Перегородка",
                length=internal_height,
                width=d,
                material=body,
                edges=Edges(length_1=EdgeType.THIN),
                quantity=qty,
            ))

    # --- Полки ---
    widths = _section_widths(p)
    for i, (sec_width, shelf_count) in enumerate(zip(widths, p.shelves_per_section)):
        if shelf_count <= 0:
            continue
        if i in p.corner_shelf_sections:
            # Радиусная полка: заготовка — КВАДРАТ со стороной R,
            # радиус вырезается по разметке. В деталировке пишем
            # радиус, чтобы мастер не отпилил прямой угол.
            r = max(CORNER_SHELF_MIN_R, min(sec_width, shelf_depths[i]))
            panels.append(Panel(
                name=f"Полка радиусная R{r} секции {i + 1}",
                length=r, width=r, material=body,
                # Скруглённый торец на виду целиком — кромим 2мм
                edges=Edges(length_1=EdgeType.THICK, width_1=EdgeType.THICK),
                quantity=shelf_count,
            ))
            continue
        panels.append(Panel(
            name=f"Полка секции {i + 1}",
            length=sec_width,
            width=shelf_depths[i],
            material=body,
            edges=Edges(length_1=EdgeType.THIN),
            quantity=shelf_count,
        ))

    # --- Разделитель зоны ящиков: крыша ящиков = дно свободной зоны.
    # Правило ядра: над ящиками ВСЕГДА есть горизонталь, иначе
    # полка «висит» посередине и мастер получает неверный раскрой ---
    internal_h_calc = p.height - p.base_height - 2 * T
    for i, dz in enumerate(p.drawer_zone_per_section):
        if dz <= 0:
            continue
        nh = p.niche_height_per_section[i]
        below = (p.hood_height if i in p.hood_sections else 0)             + (nh + T if nh else 0)
        if below + dz + T >= internal_h_calc:
            continue   # ящики занимают всю секцию — разделитель не нужен
        panels.append(Panel(
            name=f"Разделитель ящиков секции {i + 1}",
            length=widths[i],
            width=shelf_depths[i],
            material=body,
            edges=Edges(length_1=EdgeType.THIN),
            quantity=1,
        ))

    # --- Выдвижные ящики: заполняют зону ящиков секции по высоте ---
    for i, (sec_width, n_drawers) in enumerate(
        zip(widths, p.drawers_per_section)
    ):
        if n_drawers <= 0:
            continue
        drawer_inner = sec_width - DRAWER_SIDE_CLEAR  # ширина корпуса ящика
        sec_depth = depths[i]
        is_open = p.open_drawers_per_section[i]
        # Высоты фасадов: индивидуальные (пользователь сам нарисовал)
        # или равные — валидатор уже заполнил список
        heights = p.drawer_heights_per_section[i]
        by_h: dict[int, int] = {}
        for fh in heights:
            by_h[fh - 4] = by_h.get(fh - 4, 0) + 1
        # У ОТКРЫТОГО ящика (гардеробная) фасада нет вообще —
        # видно корпус короба, значит и в раскрое фасада быть не должно
        if not is_open:
            for fh, qty in by_h.items():
                panels.append(Panel(
                    name=f"Фасад ящика секции {i + 1}",
                    length=sec_width - 4,  # вкладной фасад, зазор 2мм по бокам
                    width=fh,
                    material=facade,
                    edges=Edges(
                        length_1=EdgeType.THICK, length_2=EdgeType.THICK,
                        width_1=EdgeType.THICK, width_2=EdgeType.THICK,
                    ),
                    quantity=qty,
                ))
        # Короб строится ПОД СТАНДАРТНУЮ направляющую, а не «глубина
        # минус 100»: длины 460мм в продаже нет
        slide_ln = slide_length(sec_depth)
        panels.append(Panel(
            name=f"Бок ящика секции {i + 1}",
            length=slide_ln,
            width=DRAWER_BOX_H,
            material=body,
            edges=Edges(length_1=EdgeType.THIN),
            quantity=2 * n_drawers,
        ))
        panels.append(Panel(
            name=f"Перед/зад ящика секции {i + 1}",
            length=drawer_inner - 2 * T,
            width=DRAWER_BOX_H,
            material=body,
            # У открытого ящика передняя стенка на виду — кромим 2мм
            edges=Edges(length_1=EdgeType.THICK if is_open else EdgeType.THIN),
            quantity=2 * n_drawers,
        ))
        if drawer_inner > DRAWER_HDF_MAX_W:
            # Широкий ящик: дно ЛДСП 16мм ВКЛАДНОЕ между боками —
            # накладной ХДФ на такой ширине провисает под нагрузкой
            panels.append(Panel(
                name=f"Дно ящика секции {i + 1} (усиленное)",
                length=drawer_inner - 2 * T,
                width=slide_ln,
                material=body,
                quantity=n_drawers,
            ))
        else:
            panels.append(Panel(
                name=f"Дно ящика секции {i + 1}",
                length=drawer_inner - 2,
                width=slide_ln,
                material=get_hdf(),
                quantity=n_drawers,
                grain_along_length=False,
            ))
        fittings.append(_fit(
            "slide", n_drawers,
            name=f"Направляющие {slide_ln}мм (пара)",
        ))

    # --- КАРГО: выкатной стоячий модуль ---
    # Каркас карго — металл (идёт фурнитурой), из ЛДСП режется только
    # ФАСАД: он накладной и едет вместе с корзинами
    for i in p.cargo_sections:
        cargo_h = internal_height
        _, cargo_w = facade_span(p, widths, i)
        panels.append(Panel(
            name=f"Фасад карго секции {i + 1}",
            length=cargo_h - 2 * DOOR_GAP,
            width=cargo_w,
            material=facade,
            edges=Edges(
                length_1=EdgeType.THICK, length_2=EdgeType.THICK,
                width_1=EdgeType.THICK, width_2=EdgeType.THICK,
            ),
            quantity=1,
        ))
        fittings.append(_fit(
            "cargo_slide", 1,
            name=f"Механизм карго {widths[i]}мм (секция {i + 1})",
        ))
        # Ярусы корзин: бутылка 300мм + запас на подъём
        tiers = max(2, int(cargo_h // CARGO_TIER_H))
        fittings.append(_fit("cargo_basket", tiers))
        fittings.append(_fit("handle", 1, name="Ручка карго"))

    # --- Столешница (кухонный напольный шкаф) ---
    # По блокам между нишами: над плитой столешницы НЕТ (конфорки,
    # огонь) — в реале столешницу над плитой не кладут
    if p.product_type == "kitchen_base":
        ct_runs = countertop_runs(p)
        for ri, run in enumerate(ct_runs):
            rw = run_width(run) + 2 * T
            # Нахлёст на кромку соседней плиты (см. геометрию)
            if run[0] > 0 and (run[0] - 1) in p.niche_sections:
                rw += COUNTERTOP_OVER_STOVE
            if run[-1] < p.sections - 1 and (run[-1] + 1) in p.niche_sections:
                rw += COUNTERTOP_OVER_STOVE
            # Свесы только на внешних краях гарнитура
            if ri == 0:
                rw += COUNTERTOP_OVERHANG
            if ri == len(ct_runs) - 1:
                rw += COUNTERTOP_OVERHANG
            for part_len in _split_length(rw):
                panels.append(Panel(
                    name="Столешница",
                    length=part_len,
                    width=p.depth + COUNTERTOP_OVERHANG,
                    # Столешница живёт своей жизнью: камень/дерево
                    # не обязаны совпадать с корпусом (фото 2 и 3)
                    material=(get_material(p.countertop_material)
                              if p.countertop_material else body),
                    edges=Edges(length_1=EdgeType.THICK, width_1=EdgeType.THICK,
                                width_2=EdgeType.THICK),
                    quantity=1,
                ))

    # --- Зеркало (трюмо) ---
    if p.product_type == "trumo":
        fittings.append(_fit("mirror", 1))

    # --- Врезка мойки: работа мастера по вырезу в столешнице ---
    if p.sink_sections and p.product_type == "kitchen_base":
        fittings.append(_fit("sink_cutout", len(p.sink_sections)))

    # --- Навесы (кухонный навесной шкаф) ---
    if p.product_type == "kitchen_wall":
        # Навесы — на каждую секцию (пара на модуль): одна пара на
        # ряд 2400мм не удержит шкаф с посудой
        fittings.append(_fit("wall_mount", p.sections))
        # LED-подсветка рабочей зоны: погонные метры по ширине шкафа
        if p.worklight:
            meters = max(1, round(p.width / 1000))
            fittings.append(_fit("led_strip", meters))

    # --- Задник ---
    # Если задник шире листа ХДФ (с запасом 50мм на подрезку) —
    # режем вертикальными частями по числу секций, стык на перегородках.
    back_h = p.height - 2 * BACK_GAP
    # Гардеробная система — открытая: задней стенки нет вообще
    # (стойки крепятся к стене, вещи проветриваются)
    back_runs = [] if p.product_type == "wardrobe_system" else runs
    # Задник — по блокам (в нише задника нет: вентиляция/коммуникации)
    for run in back_runs:
        rw = run_width(run) + 2 * T - 2 * BACK_GAP  # с нахлёстом на бока блока
        hdf = get_hdf()
        if rw > hdf.sheet_width - 50:
            for part_w in _split_length(rw, hdf.sheet_width - 50):
                panels.append(Panel(
                    name="Задник ХДФ (часть)",
                    length=back_h,
                    width=part_w + T,
                    material=get_hdf(),
                    quantity=1,
                    grain_along_length=False,
                ))
        else:
            panels.append(Panel(
                name="Задник ХДФ",
                length=back_h,
                width=rw,
                material=get_hdf(),
                quantity=1,
                grain_along_length=False,
            ))

    # --- Двери (накладные, по секциям — каждая своя) ---
    slots = door_layout(p, widths)
    if slots:
        by_size: dict[tuple[int, int], int] = {}
        total_hinges = 0
        for slot in slots:
            key = (slot.width, slot.height)
            by_size[key] = by_size.get(key, 0) + 1
            # Петли: до 900мм высоты — 2, до 1600 — 3, до 2000 — 4, выше — 5
            total_hinges += (2 if slot.height <= 900 else
                             3 if slot.height <= 1600 else
                             4 if slot.height <= 2000 else 5)
        curved = set(p.curved_facade_sections)
        all_edges = Edges(  # фасад кромится 2мм по кругу
            length_1=EdgeType.THICK, length_2=EdgeType.THICK,
            width_1=EdgeType.THICK, width_2=EdgeType.THICK,
        )
        # Рамочный фасад — это ПЯТЬ деталей вместо одной, и каждая
        # обязана попасть в деталировку со своим размером
        framed = p.facade_kind in FRAME_KINDS and _frame_fits(slots)
        grid_m = 0.0    # погонаж раскладки витража, мм
        insert_m2 = 0.0  # площадь вставок (стекло/решётка), м²
        # Гнутые фасады выносим отдельными строками: их не режут в
        # общем раскрое, а прессуют на шаблоне — мастер должен видеть
        # их отдельно от плоских
        curved_m2 = 0.0
        for slot in slots:
            if slot.section in curved:
                curved_m2 += slot.width * slot.height / 1_000_000
        for (w, h), qty in by_size.items():
            if not framed:
                # Сколько створок этого размера — гнутые
                n_curved = sum(
                    1 for s2 in slots
                    if s2.section in curved
                    and (s2.width, s2.height) == (w, h))
                if n_curved:
                    panels.append(Panel(
                        name="Дверь гнутая (радиусная)", length=h, width=w,
                        material=facade, edges=all_edges, quantity=n_curved,
                    ))
                if qty - n_curved > 0:
                    panels.append(Panel(
                        name="Дверь", length=h, width=w, material=facade,
                        edges=all_edges, quantity=qty - n_curved,
                    ))
                continue
            # Вертикальные бруски идут во всю высоту фасада,
            # горизонтальные встают МЕЖДУ ними — так вяжут рамку
            panels.append(Panel(
                name="Брусок рамы фасада вертикальный", length=h,
                width=FRAME_W, material=facade, edges=all_edges,
                quantity=2 * qty,
            ))
            panels.append(Panel(
                name="Брусок рамы фасада горизонтальный",
                length=w - 2 * FRAME_W, width=FRAME_W, material=facade,
                edges=all_edges, quantity=2 * qty,
            ))
            # Вставка больше просвета: с каждой стороны заходит в паз
            iw = w - 2 * FRAME_W + 2 * FRAME_GROOVE
            ih = h - 2 * FRAME_W + 2 * FRAME_GROOVE
            if p.facade_kind == "frame":
                # Филёнка — деталь листового раскроя, кромки нет
                # (сидит в пазу, торцы не видны)
                panels.append(Panel(
                    name="Филёнка фасада", length=ih, width=iw,
                    material=facade, quantity=qty,
                ))
            else:
                insert_m2 += iw * ih * qty / 1_000_000
            if p.facade_kind == "frame_glass":
                grid_m += _grid_length(p.glass_grid, iw, ih) * qty
        # Витрина без рамки (алюминиевый профиль) — раскладка тоже нужна
        if p.facade_kind == "glass":
            for (w, h), qty in by_size.items():
                grid_m += _grid_length(p.glass_grid, w, h) * qty
        # Все цены фурнитуры — из каталога (в будущем из админки).
        # Механизм считается ПО СЕКЦИЯМ: в одном ряду шкаф над
        # вытяжкой подъёмный, а соседние распашные (фото 1)
        if p.open_kind == "sliding":
            # Купе: рельсы верх+низ по ширине корпуса, ролики на
            # каждое полотно. Ручек нет — полотно берут за профиль
            fittings.append(_fit(
                "sliding_track", max(1, round(2 * p.width / 1000))))
            fittings.append(_fit("sliding_rollers", len(slots)))
        else:
            lifts = 0
            hinges = 0
            drops = 0
            for slot in slots:
                n_h = (2 if slot.height <= 900 else
                       3 if slot.height <= 1600 else
                       4 if slot.height <= 2000 else 5)
                kind = _open_kind_of(p, slot.section)
                if kind == "lift":
                    lifts += 1
                elif kind == "drop":
                    drops += 1
                else:
                    hinges += n_h
            if lifts:
                # Подъёмный механизм вместо петель: по одному на фасад
                fittings.append(_fit("lift_mechanism", lifts))
            if drops:
                # Откидной вниз: пара ограничителей на фасад
                fittings.append(_fit("flap_stay", drops))
            if hinges:
                fittings.append(_fit("hinge", hinges))
            fittings.append(_fit("handle", len(slots)))
        # Витрина/зеркало: вставка дороже глухого ЛДСП.
        # У рамочного фасада площадь вставки — по просвету рамки,
        # у безрамочного — по всему фасаду
        doors_m2 = sum(s.width * s.height for s in slots) / 1_000_000
        if p.facade_kind in ("glass", "mirror"):
            fittings.append(_fit(
                "glass_insert" if p.facade_kind == "glass" else "mirror_insert",
                max(1, round(doors_m2)),
            ))
        elif p.facade_kind == "frame_glass":
            fittings.append(_fit(
                "glass_insert", max(1, round(insert_m2 or doors_m2))))
        elif p.facade_kind == "lattice":
            fittings.append(_fit(
                "lattice_insert", max(1, round(insert_m2 or doors_m2))))
        # Раскладка витража — ПОГОНАЖ, листового раскроя тут нет
        if grid_m > 0:
            fittings.append(_fit("glass_grid", max(1, round(grid_m / 1000))))
        # Алюминиевый профиль вокруг стекла — по периметру витрин
        if p.frame_color != "none" and p.facade_kind in (
                "glass", "frame_glass", "mirror"):
            perim_m = sum(
                2 * (s.width + s.height) for s in slots) / 1000
            fittings.append(_fit("alu_profile", max(1, round(perim_m))))
        # Реечный фасад: лист тот же, но фрезеровка идёт погонажом.
        # Рейки вертикальные, шаг 50мм — считаем длину всех борозд
        if p.facade_finish == "slatted":
            slat_m = sum(
                max(1, s.width // SLAT_STEP) * s.height for s in slots) / 1000
            fittings.append(_fit("milling_slat", max(1, round(slat_m))))
        # Гнутьё: вакуумное прессование на шаблоне, цена за м²
        if curved_m2 > 0:
            fittings.append(_fit("curved_facade", max(1, round(curved_m2))))
        # Тонировка/матирование стекла — по площади остекления
        if p.glass_tint != "clear" and p.facade_kind in (
                "glass", "frame_glass", "mirror"):
            tint_m2 = sum(s.width * s.height for s in slots) / 1_000_000
            fittings.append(_fit("glass_tint", max(1, round(tint_m2))))
        # Разделители полотна купе: профиль по ширине каждого полотна
        if p.open_kind == "sliding" and p.sliding_dividers:
            run_m = p.sliding_dividers * sum(s.width for s in slots) / 1000
            fittings.append(_fit("sliding_divider", max(1, round(run_m))))
        # Резной декор на фасадах: розетка/картуш штучно, резьба —
        # погонажом по периметру фасада
        if p.facade_decor == "rosette":
            fittings.append(_fit("decor_rosette", len(slots)))
        elif p.facade_decor == "cartouche":
            fittings.append(_fit("decor_cartouche", len(slots)))
        elif p.facade_decor == "carving":
            perim_m = sum(2 * (s.width + s.height) for s in slots) / 1000
            fittings.append(_fit("decor_carving", max(1, round(perim_m))))
        # Патина/глянец — по площади всех фасадов (двери + ящики)
        if p.facade_finish in ("patina", "gloss"):
            drawer_m2 = sum(
                (widths[i] - 4) * sum(p.drawer_heights_per_section[i])
                for i in range(p.sections)
                if not p.open_drawers_per_section[i]
            ) / 1_000_000
            fittings.append(_fit(
                "finish_patina" if p.facade_finish == "patina"
                else "finish_gloss",
                max(1, round(doors_m2 + drawer_m2)),
            ))

    # --- Ручки ящиков: по одной на каждый фасад. Раньше в смете были
    # только дверные — мастер докупал бы ящичные из своего кармана ---
    drawer_handles = sum(
        n for i, n in enumerate(p.drawers_per_section)
        if n > 0 and not p.open_drawers_per_section[i])
    if drawer_handles:
        fittings.append(_fit("handle", drawer_handles, name="Ручка ящика"))

    # --- Карниз и пилястры: ПОГОНАЖ, а не листовой раскрой ---
    # Карниз идёт по фасаду и заворачивает на оба бока
    if p.cornice != "none":
        run_m = (p.width + 2 * p.depth) / 1000
        base_id = ("cornice_simple" if p.cornice == "simple"
                   else "cornice_carved")
        fittings.append(_fit(base_id, max(1, round(run_m))))
        # Зубчатый пояс идёт ДОПОЛНИТЕЛЬНО к карнизу: это отдельная
        # погонажная планка под ним (классика премиум)
        if p.cornice == "dentil":
            fittings.append(_fit("dentil", max(1, round(run_m))))
    # Пилястра стоит на каждой стойке между секциями, высотой в корпус
    if p.pilasters and p.sections > 1:
        n_pil = p.sections - 1
        run_m = n_pil * (p.height - p.base_height) / 1000
        fittings.append(_fit("pilaster", max(1, round(run_m))))
        if p.pilaster_style == "fluted":
            # Каннелюры фрезеруются по всей длине пилястры
            fittings.append(_fit("fluting", max(1, round(run_m))))
        elif p.pilaster_style == "carved":
            # Резная капитель — штучная деталь на верх каждой пилястры
            fittings.append(_fit("capital", n_pil))

    # --- Портал над вытяжкой: декоративная арка с резьбой ---
    if p.hood_portal and p.hood_sections:
        fittings.append(_fit("portal_arch", len(p.hood_sections)))

    # --- Подсветка секции ---
    # ПРАВИЛО: лента клеится ТОЛЬКО к доске — под полку или под крышу.
    # Поэтому лент столько же, сколько досок над зоной: полки, а если
    # их нет — одна крыша. В сквозной нише (крыши нет) подсветки нет
    # вообще, и в смету она не попадает.
    for i, on in enumerate(p.led_shelves_per_section):
        if not on:
            continue
        has_top = i not in full_niches(p) and i not in p.undercounter_sections
        # Лента под КАЖДОЙ доской: под каждой полкой плюс под крышей.
        # То же число, что строит геометрия — смета и 3D обязаны
        # показывать одинаковое количество лент
        n_light = p.shelves_per_section[i] + (1 if has_top else 0)
        if n_light <= 0:
            continue
        meters = max(1, round(n_light * widths[i] / 1000))
        fittings.append(_fit(
            "led_strip", meters,
            name=f"LED-подсветка полок (секция {i + 1})",
        ))

    # --- Штанги ---
    for rod in p.rods:
        fittings.append(_fit(
            "rod", 1,
            name=f"Штанга {widths[rod.section]}мм (секция {rod.section + 1})",
        ))
        fittings.append(_fit("rod_holder", 2))

    # --- Наполнение секций: сушилка, карго, брючница, корзины... ---
    # Каждая позиция идёт в смету своей строкой с ценой из каталога
    for i, ids in enumerate(p.accessories_per_section):
        for aid in ids:
            acc = get_accessory(aid)
            fittings.append(Fitting(
                name=f"{acc.name} (секция {i + 1})",
                quantity=1, unit=acc.unit, price_per_unit=acc.price,
            ))

    # --- Крепёж ---
    # Конфирматы: корпус и перегородки. Полки на них НЕ сажаем —
    # съёмная полка стоит на полкодержателях (стандарт корпусной
    # мебели: полку можно переставить по высоте)
    joints = 4 + (p.sections - 1) * 4
    fittings.append(_fit("confirmat", joints))
    total_shelves = sum(p.shelves_per_section)
    if total_shelves:
        fittings.append(_fit("shelf_holder", total_shelves * 4))
    # Гвозди задника — по периметру с шагом ~150мм, а не «30 всегда»:
    # у шкафа 4000мм тридцати гвоздей не хватит, задник заиграет
    if p.product_type != "wardrobe_system":
        per_mm = 2 * (p.width + p.height)
        fittings.append(_fit("back_nail", max(20, round(per_mm / 150))))
    # Ножки: по паре на каждые ~600мм ширины. Четырёх подпятников
    # под шкафом 3000мм не хватает — дно провисает
    if p.product_type != "kitchen_wall":
        feet = max(4, 2 * -(-p.width // 600))
        fittings.append(_fit("foot", feet))
    # Анти-опрокидывание (EN 14749): высокая мебель крепится к стене.
    # Гардеробная — ВСЕГДА: открытые стойки без задника держатся
    # только на стене
    if p.product_type == "wardrobe_system" or (
            p.height >= TIPOVER_H and p.product_type != "kitchen_wall"):
        fittings.append(_fit("wall_anchor", max(2, p.sections)))

    type_names = {
        "wardrobe": "Шкаф распашной",
        "dresser": "Тумба",
        "trumo": "Трюмо",
        "kitchen_base": "Кухонный шкаф напольный",
        "kitchen_wall": "Кухонный шкаф навесной",
        "shelving": "Стеллаж",
        "wardrobe_system": "Гардеробная система",
    }
    return Product(
        name=f"{type_names[p.product_type]} {p.width}x{p.height}x{p.depth}",
        width=p.width,
        height=p.height,
        depth=p.depth,
        panels=panels,
        fittings=fittings,
    )
