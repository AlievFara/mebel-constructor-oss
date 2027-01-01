"""Столы, барные стойки, стулья, табуреты из ЛДСП.

Конструкция панельная (как реально делают из ЛДСП):
столешница/сиденье + две боковины + царга (задняя связующая планка).
У стула сверху добавляется спинка.
"""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from core.models.fittings import get_fitting
from core.models.material import EdgeType, MaterialType, get_material
from core.models.panel import Edges, Panel
from core.models.product import Fitting, Product

T = 16              # толщина ЛДСП, мм
SIDE_INSET = 40     # боковины утоплены от краёв столешницы, мм
APRON_H = 250       # высота царги стола, мм
APRON_H_SMALL = 100 # царга табурета/стула, мм
BACK_H = 350        # высота спинки стула, мм

TableType = Literal[
    "table_dining", "bar_counter", "stool", "chair",
    "office_desk", "computer_desk",
]

# Диапазоны размеров по типу: (мин, макс) для ширины/глубины/высоты
TABLE_LIMITS: dict[str, dict[str, tuple[int, int]]] = {
    "table_dining": {"width": (800, 2400), "depth": (600, 1100), "height": (700, 800)},
    "bar_counter": {"width": (900, 3000), "depth": (350, 700), "height": (1000, 1250)},
    "stool": {"width": (300, 500), "depth": (300, 500), "height": (400, 500)},
    "chair": {"width": (350, 500), "depth": (350, 500), "height": (420, 500)},
    # Офис: единый гибкий рабочий стол (офисный/компьютерный),
    # стандарт высоты 720-760мм. computer_desk оставлен для совместимости.
    "office_desk": {"width": (800, 2200), "depth": (450, 900), "height": (720, 760)},
    "computer_desk": {"width": (800, 1600), "depth": (500, 800), "height": (720, 760)},
}

TYPE_NAMES = {
    "table_dining": "Стол обеденный",
    "bar_counter": "Барная стойка",
    "stool": "Табурет",
    "chair": "Стул",
    "office_desk": "Рабочий стол",
    "computer_desk": "Компьютерный стол",
}


DESK_TYPES = ("office_desk", "computer_desk")
DRAWER_MIN_H = 150      # минимальная высота ящика тумбы, мм
MIN_DOOR_H = 250        # минимум высоты дверцы тумбы, мм
KEYBOARD_TRAY_D = 400    # глубина полки под клавиатуру, мм
TRAY_SIDE_CLEAR = 13     # зазор на направляющую с каждой стороны


def _tray_width(p: "TableParams") -> int:
    """Ширина полки клавиатуры: весь пролёт между стойками.

    Стойки стоят на SIDE_INSET от края, толщина каждой T. Если есть
    тумба — она съедает свою ширину. Из пролёта вычитаем зазор под
    направляющие с двух сторон — полка встаёт ровно, без «воздуха».
    """
    span = p.width - 2 * SIDE_INSET - 2 * T
    if p.pedestal != "none":
        span -= p.pedestal_width
    return max(300, span - 2 * TRAY_SIDE_CLEAR)


class TableParams(BaseModel):
    """Параметры стола/стула/табурета/барной стойки."""

    product_type: TableType
    width: int = Field(ge=300, le=3000, description="Ширина, мм")
    depth: int = Field(ge=300, le=1100, description="Глубина, мм")
    height: int = Field(ge=400, le=1250, description="Высота, мм")
    body_material: str = Field(
        default="ldsp_sonoma", description="id материала из каталога",
    )
    # Для единообразия с корпусной мебелью (фасады = ящики тумбы)
    facade_material: str = "ldsp_white"
    # Встроенная тумба (только офисный/компьютерный стол).
    # Подвешена под столешницей: пользователь сам задаёт её высоту,
    # от пола она НЕ считается
    pedestal: Literal["none", "left", "right"] = "none"
    pedestal_width: int = Field(default=400, ge=250, le=600)
    pedestal_height: int = Field(default=450, ge=200, le=650)
    pedestal_drawers: int = Field(default=2, ge=0, le=5)
    # Дверца тумбы: занимает свободную зону над ящиками.
    # Как и в корпусной мебели, ящики её НЕ выгоняют.
    pedestal_door: bool = False
    # Высоты фасадов ящиков тумбы (заполняются валидатором:
    # ящики делят свою зону поровну, без пустот)
    pedestal_drawer_heights: list[int] = Field(default_factory=list)
    # Ставятся валидатором, если пришлось урезать просьбу пользователя —
    # чтобы честно сказать об этом в предупреждениях, а не молча
    pedestal_door_dropped: bool = False
    pedestal_drawers_dropped: bool = False
    # Выдвижная полка под клавиатуру (только компьютерный стол)
    keyboard_tray: bool = False

    @model_validator(mode="after")
    def _validate(self) -> "TableParams":
        limits = TABLE_LIMITS[self.product_type]
        for field in ("width", "depth", "height"):
            lo, hi = limits[field]
            v = getattr(self, field)
            if not lo <= v <= hi:
                raise ValueError(
                    f"{TYPE_NAMES[self.product_type]}: {field} должен быть "
                    f"{lo}-{hi}мм, получено {v}"
                )
        if get_material(self.body_material).type is not MaterialType.LDSP:
            raise ValueError(f"Материал '{self.body_material}' не подходит")
        if self.pedestal != "none" and self.product_type not in DESK_TYPES:
            raise ValueError("Тумба доступна только у офисных столов")
        # Полка клавиатуры доступна любому рабочему столу: один тип
        # рисует и офисный, и компьютерный вариант
        if self.keyboard_tray and self.product_type not in DESK_TYPES:
            raise ValueError("Полка клавиатуры — только у рабочих столов")
        if self.pedestal != "none":
            # Тумба висит под столешницей: выше физически некуда.
            # Подрезаем молча, а не роняем расчёт красной ошибкой
            self.pedestal_height = min(self.pedestal_height,
                                       self.height - T - 100)
            # Внутренняя высота тумбы (под дном тумбы деталей нет)
            inner = self.pedestal_height - T
            # Дверца главнее: под неё резервируем место, ящики ужимаем.
            # Если ящики физически не влезают под дверцу — снимаем дверцу
            # (предупредим в collect_table_warnings, а не упадём ошибкой).
            self.pedestal_door_dropped = False
            self.pedestal_drawers_dropped = False
            room = inner - (MIN_DOOR_H if self.pedestal_door else 0)
            n = self.pedestal_drawers
            if n > 0 and room < n * DRAWER_MIN_H:
                if self.pedestal_door and inner >= n * DRAWER_MIN_H:
                    # Ящики важнее дверцы, которой некуда встать
                    self.pedestal_door = False
                    self.pedestal_door_dropped = True
                    room = inner
                else:
                    # Не влезают даже без дверцы — уменьшаем число ящиков,
                    # а НЕ роняем расчёт красной ошибкой
                    n = max(0, inner // DRAWER_MIN_H)
                    self.pedestal_drawers_dropped = True
                    self.pedestal_drawers = n
                    room = inner - (MIN_DOOR_H if self.pedestal_door else 0)
            # Ящики делят свою зону поровну — без пустот в тумбе
            if n > 0:
                base = room // n
                heights = [base] * n
                heights[-1] += room - base * n
                self.pedestal_drawer_heights = heights
            else:
                self.pedestal_drawer_heights = []
        return self


def collect_table_warnings(p: "TableParams") -> list[str]:
    """Советы по столам: то же, что collect_warnings у корпусной мебели.

    Не запрещаем, а честно объясняем, почему получилось не так,
    как просил пользователь.
    """
    warnings: list[str] = []
    if p.pedestal == "none":
        return warnings
    if p.pedestal_door_dropped:
        warnings.append(
            f"Тумба: дверца не поместилась — ящики заняли всю высоту. "
            f"На дверцу нужно ещё {MIN_DOOR_H}мм: подними высоту тумбы "
            "или убавь ящики."
        )
    if p.pedestal_drawers_dropped:
        warnings.append(
            f"Тумба: ящиков влезло {p.pedestal_drawers} — на каждый нужно "
            f"минимум {DRAWER_MIN_H}мм. Подними высоту тумбы."
        )
    return warnings


def _fit(fitting_id: str, quantity: int) -> Fitting:
    item = get_fitting(fitting_id)
    return Fitting(
        name=item.name, quantity=quantity,
        unit=item.unit, price_per_unit=item.price_per_unit,
    )


MAX_PANEL_LEN = 2700  # деталь длиннее — режем на части (лист 2800)


def _split(length: int, max_len: int = MAX_PANEL_LEN) -> list[int]:
    """Разрезать длинную деталь на минимум равных частей ≤ max_len.

    Столешница барной стойки/длинного стола не выходит из одного листа —
    делаем составной, стыки на опорах.
    """
    if length <= max_len:
        return [length]
    parts = -(-length // max_len)
    base = length // parts
    lens = [base] * parts
    lens[-1] += length - base * parts
    return lens


def apron_span(p: "TableParams") -> tuple[float, float]:
    """Где стоит царга: (левый край, длина) в мм.

    Царга — перемычка под столешницей между боковинами. Если под
    столешницу подвешена тумба, её боковина стоит НА ПУТИ царги:
    раньше они проходили друг сквозь друга — и в 3D, и в раскрое
    (царга считалась на всю ширину стола). Теперь царга упирается
    в тумбу, как и делают на производстве.
    """
    left = SIDE_INSET + T
    right = p.width - SIDE_INSET - T
    if p.pedestal == "none":
        return left, right - left
    ped_w = p.pedestal_width
    if p.pedestal == "left":
        # Тумба слева: царга начинается за её внутренней боковиной
        ped_side = left + ped_w - T
        return ped_side + T, right - (ped_side + T)
    # Тумба справа: царга обрывается на её внутренней боковине
    ped_side = p.width - SIDE_INSET - T - ped_w
    return left, ped_side - left


def build_table(p: TableParams) -> Product:
    """Деталировка стола/стула/табурета."""
    body = get_material(p.body_material)
    apron_h = APRON_H if p.product_type not in ("stool", "chair") \
        else APRON_H_SMALL
    top_edges = Edges(
        length_1=EdgeType.THICK, length_2=EdgeType.THICK,
        width_1=EdgeType.THICK, width_2=EdgeType.THICK,
    )
    top_name = "Столешница" if p.product_type != "chair" else "Сиденье"

    panels: list[Panel] = []
    # Столешница/сиденье: длиннее листа — составная
    for part_len in _split(p.width):
        panels.append(Panel(
            name=top_name, length=part_len, width=p.depth,
            material=body, edges=top_edges, quantity=1,
        ))
    panels.append(Panel(  # боковины-опоры
        name="Боковина",
        length=p.height - T, width=p.depth - SIDE_INSET,
        material=body,
        edges=Edges(length_1=EdgeType.THICK, width_1=EdgeType.THICK),
        quantity=2,
    ))
    # Царга: упирается в тумбу (если она есть) и режется, если длинная
    apron_x, apron_len = apron_span(p)
    if apron_len > 0:
        for part_len in _split(int(apron_len)):
            panels.append(Panel(
                name="Царга", length=part_len, width=apron_h,
                material=body, edges=Edges(length_1=EdgeType.THIN),
                quantity=1,
            ))
    if p.product_type == "chair":
        panels.append(Panel(
            name="Спинка",
            length=p.width, width=BACK_H,
            material=body, edges=top_edges, quantity=1,
        ))

    fittings = [
        _fit("confirmat", 16),
        _fit("foot", 4),
    ]

    # --- Встроенная тумба: подвешена под столешницей ---
    if p.pedestal != "none":
        facade = get_material(p.facade_material)
        ped_w = p.pedestal_width
        ped_h = p.pedestal_height
        panels += [
            Panel(  # внутренняя боковина тумбы
                name="Бок тумбы",
                length=ped_h, width=p.depth - SIDE_INSET,
                material=body, edges=Edges(length_1=EdgeType.THIN), quantity=1,
            ),
            Panel(  # дно тумбы
                # Вкладное МЕЖДУ боковиной стола и боком тумбы: наружной
                # стенки у тумбы своей нет, её роль играет боковина
                # стола. Поэтому вычитается одна толщина, а не две —
                # иначе дно выходит на 16мм короче и болтается.
                name="Дно тумбы",
                length=ped_w - T, width=p.depth - SIDE_INSET,
                material=body, edges=Edges(length_1=EdgeType.THIN), quantity=1,
            ),
        ]
        # Фасады ящиков: высоты индивидуальные (валидатор заполнил),
        # одинаковые группируем в одну строку деталировки
        by_h: dict[int, int] = {}
        for fh in p.pedestal_drawer_heights:
            by_h[fh - 4] = by_h.get(fh - 4, 0) + 1
        for fh, qty in by_h.items():
            panels.append(Panel(
                name="Фасад ящика тумбы",
                length=ped_w - 4, width=fh,
                material=facade, edges=top_edges, quantity=qty,
            ))
            panels.append(Panel(
                name="Бок ящика тумбы",
                length=p.depth - SIDE_INSET - 80, width=max(fh - 40, 80),
                material=body, edges=Edges(length_1=EdgeType.THIN),
                quantity=2 * qty,
            ))
        if p.pedestal_drawers > 0:
            fittings.append(_fit("slide", p.pedestal_drawers))
            fittings.append(_fit("handle", p.pedestal_drawers))
        # Дверца тумбы: занимает свободную зону над ящиками
        if p.pedestal_door:
            door_h = ped_h - T - sum(p.pedestal_drawer_heights)
            if door_h >= MIN_DOOR_H:
                panels.append(Panel(
                    name="Дверца тумбы",
                    length=door_h - 4, width=ped_w - 4,
                    material=facade, edges=top_edges, quantity=1,
                ))
                fittings.append(_fit("hinge", 2))
                fittings.append(_fit("handle", 1))

    # --- Выдвижная полка под клавиатуру ---
    # Полка идёт ОТ СТОЙКИ ДО СТОЙКИ минус зазор под направляющие.
    # Раньше обрезалась до 700мм и «висела в воздухе» — мастер
    # получал неверный раскрой.
    if p.keyboard_tray:
        panels.append(Panel(
            name="Полка клавиатуры",
            length=_tray_width(p),
            width=KEYBOARD_TRAY_D,
            material=body,
            edges=Edges(length_1=EdgeType.THICK), quantity=1,
        ))
        fittings.append(_fit("slide", 1))

    return Product(
        name=f"{TYPE_NAMES[p.product_type]} {p.width}x{p.height}x{p.depth}",
        width=p.width, height=p.height, depth=p.depth,
        panels=panels, fittings=fittings,
    )


def build_table_geometry(p: TableParams):
    """3D-геометрия стола/стула/табурета (список Box3D)."""
    from core.geometry.wardrobe3d import Box3D, BoxType

    apron_h = APRON_H if p.product_type not in ("stool", "chair") \
        else APRON_H_SMALL
    boxes = [
        Box3D(  # столешница/сиденье сверху
            name="Столешница" if p.product_type != "chair" else "Сиденье",
            type=BoxType.TOP,
            x=0, y=p.height - T, z=0, sx=p.width, sy=T, sz=p.depth,
        ),
        Box3D(
            name="Боковина левая", type=BoxType.PANEL,
            x=SIDE_INSET, y=0, z=SIDE_INSET / 2,
            sx=T, sy=p.height - T, sz=p.depth - SIDE_INSET,
        ),
        Box3D(
            name="Боковина правая", type=BoxType.PANEL,
            x=p.width - SIDE_INSET - T, y=0, z=SIDE_INSET / 2,
            sx=T, sy=p.height - T, sz=p.depth - SIDE_INSET,
        ),
        Box3D(  # царга у заднего края, под столешницей
            name="Царга", type=BoxType.PANEL,
            x=apron_span(p)[0], y=p.height - T - apron_h, z=SIDE_INSET / 2,
            sx=max(apron_span(p)[1], 1), sy=apron_h, sz=T,
        ),
    ]
    if p.product_type == "chair":
        boxes.append(Box3D(
            name="Спинка", type=BoxType.PANEL,
            x=0, y=p.height, z=SIDE_INSET / 2,
            sx=p.width, sy=BACK_H, sz=T,
        ))

    # --- Встроенная тумба под столешницей (не от пола!) ---
    if p.pedestal != "none":
        ped_w = p.pedestal_width
        ped_top = p.height - T          # тумба висит под столешницей
        ped_bottom = ped_top - p.pedestal_height
        # У боковины стола, слева или справа
        px = SIDE_INSET + T if p.pedestal == "left" \
            else p.width - SIDE_INSET - T - ped_w
        boxes.append(Box3D(  # внутренняя боковина
            name="Бок тумбы", type=BoxType.PANEL,
            x=px + (ped_w - T if p.pedestal == "left" else 0),
            y=ped_bottom, z=SIDE_INSET / 2,
            sx=T, sy=p.pedestal_height, sz=p.depth - SIDE_INSET,
        ))
        boxes.append(Box3D(  # дно тумбы — вкладное, между стойками
            name="Дно тумбы", type=BoxType.PANEL,
            x=px + (T if p.pedestal == "right" else 0),
            y=ped_bottom, z=SIDE_INSET / 2,
            sx=ped_w - T, sy=T, sz=p.depth - SIDE_INSET,
        ))
        # Фасады ящиков стопкой снизу: заполняют свою зону без пустот
        y_cursor = ped_bottom + T
        for k, fh in enumerate(p.pedestal_drawer_heights):
            boxes.append(Box3D(
                name=f"Ящик тумбы {k + 1}", type=BoxType.DRAWER,
                x=px + 2, y=y_cursor + 2,
                z=p.depth - T + SIDE_INSET / 2,
                sx=ped_w - 4, sy=fh - 4, sz=T,
            ))
            y_cursor += fh
        # Дверца тумбы: остаток высоты над ящиками
        if p.pedestal_door:
            door_h = ped_top - y_cursor
            if door_h >= MIN_DOOR_H:
                boxes.append(Box3D(
                    name="Дверца тумбы", type=BoxType.DOOR,
                    x=px + 2, y=y_cursor + 2,
                    z=p.depth - T + SIDE_INSET / 2,
                    sx=ped_w - 4, sy=door_h - 4, sz=T,
                    hinge="left" if p.pedestal == "right" else "right",
                ))

    # --- Полка под клавиатуру: под столешницей по центру рабочей зоны ---
    if p.keyboard_tray:
        tray_w = min(
            p.width - 2 * SIDE_INSET - 2 * T
            - (p.pedestal_width if p.pedestal != "none" else 0), 700)
        del tray_w
        tw = _tray_width(p)
        # Левый край пролёта между стойками (+ тумба, если слева)
        tx = SIDE_INSET + T             + (p.pedestal_width if p.pedestal == "left" else 0)             + TRAY_SIDE_CLEAR
        boxes.append(Box3D(
            name="Полка клавиатуры", type=BoxType.PANEL,
            x=tx, y=p.height - T - 60, z=p.depth - KEYBOARD_TRAY_D - 20,
            sx=tw, sy=T, sz=KEYBOARD_TRAY_D,
        ))
    return boxes
