"""3D-геометрия шкафа: позиции панелей в пространстве.

Система координат (мм):
- X — ширина (вправо), 0 у левого бока
- Y — высота (вверх), 0 на полу
- Z — глубина (к зрителю), 0 у задней стенки

Каждая деталь — параллелепипед Box3D. Фронт (Three.js) просто
рендерит боксы, вся геометрия считается здесь — ядро остаётся
единственным источником истины.
"""

from enum import Enum

from pydantic import BaseModel

from core.models.accessories import get_accessory
from core.models.appliance_gaps import COUNTERTOP_OVER_STOVE
from core.models.wardrobe import (
    BACK_GAP,
    CORNICE_H,
    CORNICE_OUT,
    PILASTER_OUT,
    PILASTER_W,
    COUNTERTOP_OVERHANG,
    COUNTERTOP_T,
    DOOR_GAP,
    KITCHEN_WALL_Y,
    SHELF_SETBACK,
    T,
    CAPITAL_H,
    CARGO_TIER_H,
    CORNER_SHELF_MIN_R,
    WardrobeParams,
    _even_gaps,
    _open_kind_of,
    _section_depths,
    _section_widths,
    countertop_runs,
    door_layout,
    facade_span,
    full_niches,
    section_runs,
)

def _hood_of(p: "WardrobeParams", i: int) -> int:
    """Высота корпуса встроенной вытяжки в секции (0 — если её нет)."""
    return p.hood_height if i in p.hood_sections else 0


BASE_RECESS = 20   # заглубление цоколя от фасада, мм
LED_DROP = 12      # лента ниже доски, к которой приклеена, мм
LED_H = 10         # высота профиля ленты, мм
ROD_DIAMETER = 25  # диаметр штанги, мм
ROD_DROP = 80      # штанга ниже верхней границы секции, мм


def _boards_over(boxes: list["Box3D"], sx0: float, w: float,
                 above: float) -> list[float]:
    """Y НИЗА горизонтальных досок, накрывающих участок [sx0, sx0+w].

    ПРАВИЛО: подсветка приклеивается ТОЛЬКО к горизонтальной доске —
    к полке или к крыше. Ни к штанге, ни «в воздух» на произвольной
    высоте лента не крепится: её физически не к чему привинтить.
    Возвращает высоты досок ВЫШЕ уровня `above` (под дном секции
    свет не вешают — он светил бы в чужую полку).
    """
    ys: list[float] = []
    for b in boxes:
        if b.type is not BoxType.PANEL or b.sy > 2 * T:
            continue
        if b.y <= above + 1:
            continue
        # Доска должна реально накрывать участок, а не задевать краем
        if min(b.x + b.sx, sx0 + w) - max(b.x, sx0) < w * 0.5:
            continue
        ys.append(b.y)
    return sorted(set(ys))


class BoxType(str, Enum):
    PANEL = "panel"     # корпус: бока, крыша, дно, перегородки, полки
    DOOR = "door"       # фасады (в 3D можно скрывать/делать прозрачными)
    BACK = "back"       # задник
    BASE = "base"       # цоколь
    ROD = "rod"         # штанга (рендерится цилиндром)
    DRAWER = "drawer"   # фасад выдвижного ящика
    TOP = "top"         # столешница
    MIRROR = "mirror"   # зеркало (трюмо)
    LIGHT = "light"     # LED-подсветка рабочей зоны
    SINK = "sink"       # мойка со смесителем (на столешнице)
    ACCESSORY = "accessory"  # наполнение секции (сушилка, карго, корзина)
    ZONE = "zone"       # невидимый объём секции: клик и подсветка выбора
    # Погонаж классики: карниз сверху и пилястры между секциями.
    # В раскрой НЕ идут (это профиль), но в 3D их видно
    TRIM = "trim"


class Box3D(BaseModel):
    name: str
    type: BoxType
    x: float  # левый-нижний-задний угол
    y: float
    z: float
    sx: float  # размеры по осям
    sy: float
    sz: float
    hinge: str | None = None  # для дверей: "left" | "right" — сторона петель
    shape: str | None = None  # для зеркала: "rect" | "oval"
    # К какой секции относится деталь (0-based). None = общая деталь
    # корпуса (бок, крыша, задник). Нужен фронту: клик по секции в 3D.
    section: int | None = None
    # id наполнения из каталога accessories — фронт по нему рисует
    # реальную модель (решётку сушилки, сетку корзины, LED-полосу),
    # а не безликий прямоугольник
    kind: str | None = None
    # Номер ящика (в своей секции), ВНУТРИ которого лежит наполнение.
    # Такой элемент выезжает ВМЕСТЕ с ящиком — иначе лоток остаётся
    # висеть в воздухе, а в закрытом ящике его вообще не видно.
    in_drawer: int | None = None


def build_geometry(p: WardrobeParams) -> list[Box3D]:
    """Полная 3D-сцена шкафа из параметров."""
    boxes: list[Box3D] = []
    internal_width = p.width - 2 * T
    shelf_depth = p.depth - SHELF_SETBACK
    bottom_y = p.base_height          # низ дна
    top_y = p.height - T              # низ крыши
    internal_h = top_y - (bottom_y + T)

    # Глубина каждой секции. ФАСАДНАЯ плоскость общая (z = p.depth),
    # поэтому мелкая секция «отступает» назад — к стене, а не вперёд:
    # иначе гардеробная получилась бы ступенькой в комнату.
    depths = _section_depths(p)
    z0_of = lambda i: p.depth - depths[i]          # задняя граница секции
    sz_of = lambda i: depths[i] - SHELF_SETBACK    # глубина полки секции

    # --- Бока ---
    boxes.append(Box3D(name="Бок левый", type=BoxType.PANEL,
                       x=0, y=0, z=z0_of(0), sx=T, sy=p.height,
                       sz=depths[0]))
    boxes.append(Box3D(name="Бок правый", type=BoxType.PANEL,
                       x=p.width - T, y=0, z=z0_of(p.sections - 1),
                       sx=T, sy=p.height, sz=depths[-1]))

    # Крыша строится по блокам ниже (после расчёта секций) —
    # в нише техника идёт на всю высоту, крыша её не накрывает

    # --- Перегородки и границы секций ---
    widths = _section_widths(p)
    # x-координата левого края каждой секции
    section_x: list[float] = []
    cursor = float(T)
    for i, w in enumerate(widths):
        section_x.append(cursor)
        cursor += w
        if i < p.sections - 1:
            # Перегородка рядом с нишей идёт на всю высоту (стойка проёма)
            deep = full_niches(p) | set(p.undercounter_sections)
            near_niche = i in deep or (i + 1) in deep
            # Стойка между секциями разной глубины — по более глубокой
            part_sz = max(sz_of(i), sz_of(i + 1))
            part_z = p.depth - SHELF_SETBACK - part_sz
            boxes.append(Box3D(
                name=f"Перегородка {i + 1}", type=BoxType.PANEL,
                x=cursor, y=bottom_y + T if not near_niche else 0,
                z=part_z if not near_niche else 0,
                sx=T,
                sy=internal_h if not near_niche else top_y,
                sz=part_sz if not near_niche else p.depth,
            ))
            cursor += T

    # --- Крыша, дно и цоколь: только в блоках без ниш ---
    runs = section_runs(p)
    for run in runs:
        rx = section_x[run[0]]
        rw = sum(widths[i] for i in run) + T * (len(run) - 1)
        rd = max(depths[i] for i in run)   # блок по самой глубокой секции
        rz = p.depth - rd
        boxes.append(Box3D(name="Крыша", type=BoxType.PANEL,
                           x=rx, y=top_y, z=rz, sx=rw, sy=T, sz=rd))
        boxes.append(Box3D(name="Дно", type=BoxType.PANEL,
                           x=rx, y=bottom_y, z=rz, sx=rw, sy=T, sz=rd))
        if p.base_height > 0:
            boxes.append(Box3D(
                name="Цоколь", type=BoxType.BASE,
                x=rx, y=0, z=p.depth - BASE_RECESS - T,
                sx=rw, sy=p.base_height, sz=T,
            ))

    # --- Ящики: заполняют зону ящиков секции (равные по высоте) ---
    for i, (sx0, w, n_drawers) in enumerate(
        zip(section_x, widths, p.drawers_per_section)
    ):
        if n_drawers <= 0:
            continue
        # Индивидуальные высоты фасадов (валидатор всегда заполняет)
        heights = p.drawer_heights_per_section[i] \
            or [p.drawer_zone_per_section[i] / n_drawers] * n_drawers
        # Ящики снизу (обычно) или сверху секции — остальное под дверцу
        y_cursor = (top_y - sum(heights)) if p.drawers_on_top_per_section[i] \
            else (bottom_y + T)
        is_open = p.open_drawers_per_section[i]
        for k, fh in enumerate(heights):
            # Открытый ящик: фасада нет, спереди видна стенка короба —
            # она ниже проёма и из корпусного материала (kind="open")
            box_h = min(fh - 4, 150) if is_open else fh - 4
            boxes.append(Box3D(
                name=f"Ящик {k + 1} секции {i + 1}", type=BoxType.DRAWER,
                section=i, kind="open" if is_open else None,
                x=sx0 + 2,
                y=y_cursor + 2,
                z=p.depth if not is_open else p.depth - SHELF_SETBACK,
                sx=w - 4, sy=box_h, sz=T,
            ))
            y_cursor += fh

    # --- КАРГО: узкая секция целиком выкатывается вперёд.
    # Фасад — как у ящика (kind="cargo"), корзины лежат ВНУТРИ
    # модуля (in_drawer=0) и едут вместе с ним ---
    for i in p.cargo_sections:
        sx0, w = section_x[i], widths[i]
        cargo_h = internal_h
        # Фасад карго считается ТОЙ ЖЕ формулой, что и двери, иначе
        # налезает на соседний фасад
        cx0, cw = facade_span(p, widths, i)
        boxes.append(Box3D(
            name=f"Карго секции {i + 1}", type=BoxType.DRAWER,
            section=i, kind="cargo",
            x=cx0, y=bottom_y + T + DOOR_GAP, z=p.depth,
            sx=cw, sy=cargo_h - 2 * DOOR_GAP, sz=T,
        ))
        tiers = max(2, int(cargo_h // CARGO_TIER_H))
        step = cargo_h / tiers
        for k in range(tiers):
            boxes.append(Box3D(
                name=f"Корзина {k + 1} карго (секция {i + 1})",
                type=BoxType.ACCESSORY, section=i, kind="cargo_basket",
                in_drawer=0,
                x=sx0 + 8, y=bottom_y + T + step * k + 20,
                z=p.depth - depths[i] + 40,
                sx=max(w - 16, 40), sy=min(step - 40, 240),
                sz=max(depths[i] - 120, 80),
            ))

    # --- Антресоль: дно-полка над проёмом техники. Шкаф
    # «проглатывает» холодильник, а не оставляет дыру до крыши ---
    for i in p.niche_sections:
        nh = p.niche_height_per_section[i]
        if not nh:
            continue
        boxes.append(Box3D(
            name=f"Дно антресоли секции {i + 1}", type=BoxType.PANEL,
            section=i,
            x=section_x[i], y=bottom_y + T + nh, z=0,
            sx=widths[i], sy=T, sz=p.depth,
        ))

    # --- Объём каждой секции: невидимый бокс для клика и подсветки.
    # Без него по секции БЕЗ полок кликнуть было не по чему.
    for i, (sx0, w) in enumerate(zip(section_x, widths)):
        if i in p.undercounter_sections or i in full_niches(p):
            continue          # там стоит техника, а не наполнение
        nh = p.niche_height_per_section[i] if i in p.niche_sections else 0
        # У ниши с антресолью настраивается только зона НАД техникой
        z0 = bottom_y + T + (nh + T if nh else 0)
        boxes.append(Box3D(
            name=f"Секция {i + 1}", type=BoxType.ZONE, section=i,
            x=sx0, y=z0, z=p.depth - SHELF_SETBACK - sz_of(i),
            sx=w, sy=internal_h - (nh + T if nh else 0), sz=sz_of(i),
        ))

    # --- Разделитель зоны ящиков: ОБЯЗАТЕЛЬНАЯ горизонталь вплотную
    # к ящикам. Это не полка «где-то посередине», а крыша ящиков и
    # одновременно дно свободной зоны — правило ядра. ---
    for i, dz in enumerate(p.drawer_zone_per_section):
        if dz <= 0:
            continue
        nh = p.niche_height_per_section[i]
        below = _hood_of(p, i) + (nh + T if nh else 0)
        if p.drawers_on_top_per_section[i]:
            # Ящики сверху: разделитель под ними
            y = top_y - dz - T
        else:
            # Ящики снизу: разделитель прямо над последним ящиком
            y = bottom_y + T + below + dz
        # Только если над/под ящиками реально остаётся зона
        if bottom_y + T + below < y < top_y - T:
            boxes.append(Box3D(
                name=f"Разделитель ящиков секции {i + 1}",
                type=BoxType.PANEL, section=i,
                x=section_x[i], y=y,
                z=p.depth - SHELF_SETBACK - sz_of(i),
                sx=widths[i], sy=T, sz=sz_of(i),
            ))

    # --- Полки: в СВОБОДНОЙ зоне секции (над ящиками или под ними) ---
    for i, (sx0, w, count) in enumerate(
        zip(section_x, widths, p.shelves_per_section)
    ):
        if count <= 0:
            continue
        dz = p.drawer_zone_per_section[i]
        # Низ секции могут занимать вытяжка или проём техники —
        # полки живут только выше них
        nh = p.niche_height_per_section[i]
        below = _hood_of(p, i) + (nh + T if nh else 0)
        # Зона ящиков закрыта разделителем — полки делят остаток
        free_h = internal_h - dz - below - (T if dz else 0)
        if free_h <= 0:
            continue
        # ПРОСВЕТЫ между полками равны, а не расстояния между их осями.
        # Толщина самих полок вычитается из свободной высоты — иначе
        # крайние ярусы выходят на пол-толщины выше средних, и в
        # деталировке «337» превращается в 341/333/333/341.
        gaps = _even_gaps(free_h, count)
        zone_y = bottom_y + T + below + (
            0 if p.drawers_on_top_per_section[i] else dz + (T if dz else 0))
        sec_z = p.depth - SHELF_SETBACK - sz_of(i)
        shelf_y = zone_y
        for k in range(1, count + 1):
            # Низ k-й полки: все просветы под ней + уже стоящие полки
            shelf_y += gaps[k - 1] + (T if k > 1 else 0)
            if i in p.corner_shelf_sections:
                # Радиусная угловая полка: четверть круга радиусом R.
                # Фронт рисует скругление, ядро отдаёт габарит R×R —
                # ровно ту заготовку, что уходит в раскрой
                r = max(CORNER_SHELF_MIN_R, min(w, sz_of(i)))
                boxes.append(Box3D(
                    name=f"Полка радиусная {k} секции {i + 1}",
                    type=BoxType.PANEL, section=i, kind=f"radius:{r}",
                    x=sx0, y=shelf_y, z=p.depth - SHELF_SETBACK - r,
                    sx=r, sy=T, sz=r,
                ))
            else:
                boxes.append(Box3D(
                    name=f"Полка {k} секции {i + 1}", type=BoxType.PANEL,
                    section=i,
                    x=sx0, y=shelf_y, z=sec_z,
                    sx=w, sy=T, sz=sz_of(i),
                ))

    # --- Штанги: под крышей (below_shelf=0) или под k-й полкой снизу ---
    for rod in p.rods:
        i = rod.section
        shelves = p.shelves_per_section[i]
        dz = p.drawer_zone_per_section[i]
        # Те же просветы, что и у полок — штанга обязана попадать
        # ровно под полку, а не «примерно туда»
        rod_gaps = _even_gaps(internal_h - dz, shelves)
        on_top = p.drawers_on_top_per_section[i]
        zone_y = bottom_y + T + (0 if on_top else dz)
        if rod.y is not None:
            # Ручная высота: пользователь сам развесил штанги по ярусам
            # (в гардеробной их в одной секции две-три). Клампим корпусом,
            # чтобы штанга не улетела за крышу.
            rod_y = min(max(float(rod.y), zone_y + 100), top_y - 40)
        else:
            if rod.below_shelf == 0:
                # Под крышей, а если сверху ящики — под ними
                ceiling_y = (zone_y + internal_h - dz) if on_top else top_y
            else:
                # y k-й полки снизу (как в блоке полок выше)
                ceiling_y = (zone_y + sum(rod_gaps[:rod.below_shelf])
                             + T * (rod.below_shelf - 1))
            rod_y = ceiling_y - ROD_DROP - ROD_DIAMETER / 2
        # Штанга живёт по центру СВОЕЙ секции по глубине
        rod_z = p.depth - depths[i] / 2 - ROD_DIAMETER / 2
        boxes.append(Box3D(
            name=f"Штанга секции {i + 1}", type=BoxType.ROD,
            section=i,
            x=section_x[i], y=rod_y, z=rod_z,
            sx=widths[i], sy=ROD_DIAMETER, sz=ROD_DIAMETER,
        ))

    # --- Подсветка полок: лента под КАЖДОЙ доской секции.
    # Если полок нет — одна лента под крышей. Если над зоной нет
    # ни полки, ни крыши (сквозная ниша) — подсветки нет вообще ---
    for i, on in enumerate(p.led_shelves_per_section):
        if not on or i in full_niches(p) or i in p.undercounter_sections:
            continue
        sx0, w = section_x[i], widths[i]
        floor_y = bottom_y + T + _hood_of(p, i)
        boards = _boards_over(boxes, sx0, w, floor_y)
        for k, by in enumerate(boards):
            boxes.append(Box3D(
                name=f"LED под доской {k + 1} (секция {i + 1})",
                type=BoxType.LIGHT, section=i,
                x=sx0 + 10, y=by - LED_DROP,
                z=p.depth - SHELF_SETBACK - 40,
                sx=w - 20, sy=LED_H, sz=30,
            ))

    # --- Наполнение секций: показываем габаритной вставкой, чтобы
    # пользователь видел, что место занято (сетка/корзина/лоток) ---
    for i, ids in enumerate(p.accessories_per_section):
        for k, aid in enumerate(ids):
            acc = get_accessory(aid)
            in_drawer: int | None = None
            w = widths[i]
            dz = p.drawer_zone_per_section[i]
            on_top = p.drawers_on_top_per_section[i]
            free_y = bottom_y + T + _hood_of(p, i) + (0 if on_top else dz)
            free_h = internal_h - dz - _hood_of(p, i)
            if acc.zone == "under_top":
                # ПРАВИЛО: подсветка крепится ТОЛЬКО к горизонтальной
                # доске. Ручная высота не ставит ленту «куда попало»,
                # а ВЫБИРАЕТ ближайшую доску — полку или крышу.
                # Доски нет (сквозная ниша) — светильника нет вовсе.
                boards = _boards_over(
                    boxes, section_x[i], widths[i],
                    bottom_y + T + _hood_of(p, i))
                if not boards:
                    continue
                want = p.accessory_y.get(f"{i}:{aid}")
                board = (min(boards, key=lambda b: abs(b - want))
                         if want else boards[-1])   # без выбора — крыша
                y = board - LED_DROP
                sy = LED_H
            elif acc.mount_y:
                # Эргономика: у элемента своя правильная высота от пола
                # (брюки не вешают на дно, обувь не ставят к лицу).
                # Если не влезает — прижимаем к свободной зоне.
                sy = acc.height
                y = acc.mount_y
                lo = free_y + 10
                hi = free_y + free_h - sy - 10
                if hi < lo:
                    y, sy = lo, max(60, free_h - 20)
                else:
                    y = min(max(y, lo), hi)
            elif acc.zone == "shelf":
                # Сушилка/карусель — в верхней части свободной зоны
                y = free_y + free_h * 0.55
                sy = min(acc.height, free_h * 0.4)
            elif acc.zone == "drawer":
                # Лоток кладём в САМЫЙ ВЕРХНИЙ ящик секции — туда,
                # куда складывают приборы и мелочь
                dh = p.drawer_heights_per_section[i]
                n_dr = p.drawers_per_section[i]
                if n_dr > 0 and dh:
                    in_drawer = n_dr - 1
                    top_of = bottom_y + T + sum(dh[:n_dr])
                    y = top_of - min(dh[-1], 120) + 10
                    sy = min(dh[-1] - 20, 90)
                else:
                    y = bottom_y + T + max(dz - 60, 20)
                    sy = 40
            elif acc.zone == "door":
                # Рейлинг/подъёмник — у самого фасада сверху
                y = free_y + free_h - 60
                sy = 30
            else:
                # Выкатные — снизу свободной зоны, друг над другом
                y = free_y + 40 + k * (acc.height + 60)
                sy = min(acc.height, free_h * 0.45)
            # Ручная высота от пользователя главнее авто-расчёта:
            # он сам решает, где висеть сушилке или корзине
            manual = p.accessory_y.get(f"{i}:{aid}")
            if manual and acc.zone not in ("drawer", "under_top"):
                lo = free_y + 10
                hi = max(lo, free_y + free_h - sy - 10)
                y = min(max(manual, lo), hi)
            boxes.append(Box3D(
                name=acc.name, type=BoxType.ACCESSORY, section=i, kind=aid,
                in_drawer=in_drawer,
                x=section_x[i] + 20, y=y, z=40,
                sx=max(w - 40, 40), sy=max(sy, 20), sz=max(p.depth - 90, 60),
            ))

    # --- Задник: по блокам (в нише задника нет).
    # Гардеробная система — открытая, задней стенки у неё нет ---
    for run in ([] if p.product_type == "wardrobe_system" else runs):
        rx = max(section_x[run[0]] - T + BACK_GAP, BACK_GAP)
        r_end = section_x[run[-1]] + widths[run[-1]] + T
        boxes.append(Box3D(
            name="Задник", type=BoxType.BACK,
            x=rx, y=BACK_GAP, z=-4,
            sx=min(r_end, p.width - BACK_GAP) - rx,
            sy=p.height - 2 * BACK_GAP, sz=4,
        ))

    # --- Двери: по секциям, каждая в своей вертикальной зоне ---
    for d, slot in enumerate(door_layout(p, widths)):
        boxes.append(Box3D(
            name=f"Дверь {d + 1}", type=BoxType.DOOR,
            section=slot.section,
            # Вид фасада и механизм — фронт рисует стекло/зеркало
            # и поднимает дверь вверх вместо поворота
            # Фронт по этой строке рисует стекло/зеркало/рамку с
            # филёнкой и переплёт витража: вид:механизм:колонкиxряды[a]
            # вид:механизм_ЭТОЙ_секции:раскладка:цвет_профиля
            kind=(f"{p.facade_kind}:"
                  f"{'sliding' if p.open_kind == 'sliding' else _open_kind_of(p, slot.section)}:"
                  f"{p.glass_grid.cols}x{p.glass_grid.rows}"
                  f"@{p.glass_grid.style}:"
                  f"{p.frame_color}:{p.facade_finish}:"
                  f"{p.lattice_pattern}:{p.glass_tint}:"
                  f"{'curved' if slot.section in set(p.curved_facade_sections) else 'flat'}:"
                  f"{p.facade_decor}:{p.sliding_dividers}"),
            # Полотна купе едут в ДВУХ плоскостях перед корпусом:
            # переднее чуть дальше от фасадной линии, заднее ближе —
            # так соседние полотна разъезжаются друг за друга
            x=slot.x, y=slot.y,
            z=(p.depth + (T + 6 if slot.hinge == "front" else 2)
               if p.open_kind == "sliding" else p.depth),
            sx=slot.width, sy=slot.height, sz=T,
            hinge=slot.hinge,
        ))

    # --- Столешница (кухонный напольный): по блокам, над нишей
    # с плитой столешницы нет ---
    if p.product_type == "kitchen_base":
        ct_runs = countertop_runs(p)
        for ri, run in enumerate(ct_runs):
            rx = section_x[run[0]] - T
            rw = sum(widths[i] for i in run) + T * (len(run) - 1) + 2 * T
            # Столешница нависает на кромку плиты, закрывая щель:
            # без нахлёста между ними видна дыра
            if run[0] > 0 and (run[0] - 1) in p.niche_sections:
                rx -= COUNTERTOP_OVER_STOVE
                rw += COUNTERTOP_OVER_STOVE
            if run[-1] < p.sections - 1 and (run[-1] + 1) in p.niche_sections:
                rw += COUNTERTOP_OVER_STOVE
            if ri == 0:
                rx -= COUNTERTOP_OVERHANG
                rw += COUNTERTOP_OVERHANG
            if ri == len(ct_runs) - 1:
                rw += COUNTERTOP_OVERHANG
            boxes.append(Box3D(
                name="Столешница", type=BoxType.TOP,
                x=rx, y=p.height, z=0,
                sx=rw,
                sy=COUNTERTOP_T,
                sz=p.depth + COUNTERTOP_OVERHANG,
            ))

    # --- Мойка со смесителем: на столешнице над секцией-мойкой ---
    if p.product_type == "kitchen_base" and p.sink_sections:
        for idx in p.sink_sections:
            sw = widths[idx]
            boxes.append(Box3D(
                name="Мойка", type=BoxType.SINK,
                x=section_x[idx], y=p.height, z=0,
                sx=sw, sy=COUNTERTOP_T, sz=p.depth,
            ))

    # --- Зеркало (трюмо): форма и размер настраиваются ---
    if p.product_type == "trumo":
        mirror_w = min(p.mirror_width or int(p.width * 0.7), p.width)
        boxes.append(Box3D(
            name="Зеркало", type=BoxType.MIRROR,
            x=(p.width - mirror_w) / 2, y=p.height, z=40,
            sx=mirror_w, sy=p.mirror_height, sz=18,
            shape=p.mirror_shape,
        ))

    # --- LED-подсветка рабочей зоны: планка под дном навесного шкафа ---
    if p.product_type == "kitchen_wall" and p.worklight:
        boxes.append(Box3D(
            name="LED-подсветка", type=BoxType.LIGHT,
            x=T, y=-10, z=p.depth - 60,
            sx=p.width - 2 * T, sy=10, sz=30,
        ))

    # --- Карниз: погонажная деталь поверх крыши, с выносом
    # вперёд и на бока. У напольной кухни его нет — там столешница ---
    if p.cornice != "none" and p.product_type != "kitchen_base":
        boxes.append(Box3D(
            name="Карниз", type=BoxType.TRIM, kind=f"cornice:{p.cornice}",
            x=-CORNICE_OUT, y=p.height, z=0,
            sx=p.width + 2 * CORNICE_OUT, sy=CORNICE_H,
            sz=p.depth + CORNICE_OUT,
        ))
        if p.cornice == "dentil":
            # Зубчатый пояс — отдельная планка ПОД карнизом
            boxes.append(Box3D(
                name="Зубчатый пояс", type=BoxType.TRIM, kind="dentil",
                x=-CORNICE_OUT / 2, y=p.height - 46, z=0,
                sx=p.width + CORNICE_OUT, sy=46,
                sz=p.depth + CORNICE_OUT / 2,
            ))

    # --- Портал над вытяжкой: декоративная арка вокруг вытяжки.
    # Ставится ПЕРЕД фасадной плоскостью, накрывает секцию вытяжки ---
    if p.hood_portal:
        for i in p.hood_sections:
            boxes.append(Box3D(
                name=f"Портал вытяжки (секция {i + 1})", type=BoxType.TRIM,
                kind="portal",
                x=section_x[i] - T, y=bottom_y + T,
                z=p.depth + T,
                sx=widths[i] + 2 * T, sy=internal_h, sz=PILASTER_OUT + 15,
            ))

    # --- Пилястры: накладные колонны на стойках между секциями.
    # Стоят ПЕРЕД фасадом, поэтому ни с чем не сливаются ---
    if p.pilasters and p.sections > 1:
        for i in range(p.sections - 1):
            # Центр пилястры — середина перегородки
            cx = section_x[i] + widths[i] + T / 2
            has_cap = p.pilaster_style == "carved"
            body_h = top_y + T - bottom_y - (CAPITAL_H if has_cap else 0)
            boxes.append(Box3D(
                name=f"Пилястра {i + 1}", type=BoxType.TRIM,
                # kind несёт стиль: фронт рисует каннелюры фрезеровкой
                kind=f"pilaster:{p.pilaster_style}",
                x=cx - PILASTER_W / 2, y=bottom_y, z=p.depth + T,
                sx=PILASTER_W, sy=body_h, sz=PILASTER_OUT,
            ))
            if has_cap:
                # Резная капитель шире ствола — как у настоящей колонны
                boxes.append(Box3D(
                    name=f"Капитель пилястры {i + 1}", type=BoxType.TRIM,
                    kind="capital",
                    x=cx - PILASTER_W / 2 - 12, y=bottom_y + body_h,
                    z=p.depth + T,
                    sx=PILASTER_W + 24, sy=CAPITAL_H,
                    sz=PILASTER_OUT + 10,
                ))

    # --- Навесной кухонный шкаф висит на стене ---
    if p.product_type == "kitchen_wall":
        for box in boxes:
            box.y += KITCHEN_WALL_Y

    return boxes
