"""Чертёжные проекции мебели для PDF: спереди, сбоку, сверху.

Мастер и клиент должны ВИДЕТЬ, что за мебель заказана, а не только
читать таблицу деталей. Рисуем векторные проекции из той же
геометрии Box3D, что и 3D-сцена — источник истины один.

Каждая проекция — с габаритными размерными линиями, как на чертеже.
"""

from reportlab.graphics.shapes import Drawing, Group, Line, Rect, String
from reportlab.lib import colors

from core.geometry.dimensions import DimChain, build_dimensions
from core.geometry.wardrobe3d import Box3D
from core.i18n import t
from core.pdf.fonts import FONT, fonts_for

# Цвета проекции: корпус, фасады, техника/наполнение
BODY = colors.HexColor("#c9a165")
FACADE = colors.HexColor("#f0efec")
ACCENT = colors.HexColor("#8a8f96")
LINE = colors.HexColor("#4a4a4a")
DIM = colors.HexColor("#2563eb")

# Что не рисуем: служебные объёмы и «призрачные» боксы
SKIP = {"zone", "sink"}


def _fill_for(box_type: str) -> colors.Color:
    # Карниз и пилястры — декор фасадной группы, красим как фасад,
    # чтобы на проекции их было видно отдельно от корпуса
    if box_type in ("door", "drawer", "trim"):
        return FACADE
    if box_type in ("accessory", "rod", "light", "mirror"):
        return ACCENT
    return BODY


def _dim_line(g: Group, x1: float, y1: float, x2: float, y2: float,
              label: str, vertical: bool = False,
              font: str = FONT) -> None:
    """Размерная линия с засечками и подписью."""
    g.add(Line(x1, y1, x2, y2, strokeColor=DIM, strokeWidth=0.6))
    tick = 3
    if vertical:
        g.add(Line(x1 - tick, y1, x1 + tick, y1, strokeColor=DIM, strokeWidth=0.6))
        g.add(Line(x2 - tick, y2, x2 + tick, y2, strokeColor=DIM, strokeWidth=0.6))
        # Подпись СПРАВА от линии: вертикальные цепочки стоят справа от
        # вида, слева подпись легла бы прямо на чертёж
        g.add(String(x1 + 5, (y1 + y2) / 2 - 2, label, fontSize=6,
                     fontName=font, fillColor=DIM, textAnchor="start"))
    else:
        g.add(Line(x1, y1 - tick, x1, y1 + tick, strokeColor=DIM, strokeWidth=0.6))
        g.add(Line(x2, y2 - tick, x2, y2 + tick, strokeColor=DIM, strokeWidth=0.6))
        g.add(String((x1 + x2) / 2, y1 - 8, label, fontSize=6,
                     fontName=font, fillColor=DIM, textAnchor="middle"))


# Какие оси модели видны на каждой проекции: (горизонталь, вертикаль).
# По ним размерная цепочка понимает, где её рисовать
AXES = {"front": ("x", "y"), "side": ("z", "y"), "top": ("x", "z")}


def _projection(
    boxes: list[Box3D], plane: str, size: float, title: str,
    chains: list[DimChain] | None = None, font: str = FONT,
) -> Drawing:
    """Одна проекция: plane = front | side | top."""
    vis = [b for b in boxes if b.type not in SKIP]
    if not vis:
        return Drawing(size, size)

    # Оси проекции: (горизонталь, вертикаль) из осей модели
    if plane == "front":      # смотрим по -Z: X вправо, Y вверх
        gh = lambda b: (b.x, b.sx)
        gv = lambda b: (b.y, b.sy)
        depth_key = lambda b: b.z          # ближние рисуем последними
    elif plane == "side":     # смотрим по -X: Z вправо, Y вверх
        gh = lambda b: (b.z, b.sz)
        gv = lambda b: (b.y, b.sy)
        depth_key = lambda b: b.x
    else:                     # top: X вправо, Z вверх
        gh = lambda b: (b.x, b.sx)
        gv = lambda b: (b.z, b.sz)
        depth_key = lambda b: b.y

    hs = [gh(b) for b in vis]
    vs = [gv(b) for b in vis]
    h_min = min(h[0] for h in hs)
    h_max = max(h[0] + h[1] for h in hs)
    v_min = min(v[0] for v in vs)
    v_max = max(v[0] + v[1] for v in vs)
    w_mm = max(h_max - h_min, 1)
    h_mm = max(v_max - v_min, 1)

    # Место под размерные цепочки: их теперь две по каждой стороне
    # (секции + габарит), одного отступа мало
    pad = 44
    k = min((size - pad * 2) / w_mm, (size - pad * 2) / h_mm)
    # Вид сдвинут влево-вверх: справа живут цепочки ярусов с подписями,
    # снизу — цепочки ширин. Центрировать по-честному тут нельзя
    ox = max((size - w_mm * k) / 2 - 12, 6)
    oy = (size - h_mm * k) / 2 + 8

    d = Drawing(size, size)
    g = Group()
    # Дальние объекты первыми, ближние поверх — читается объём
    for b in sorted(vis, key=depth_key):
        x0, sx = gh(b)
        y0, sy = gv(b)
        g.add(Rect(
            ox + (x0 - h_min) * k, oy + (y0 - v_min) * k,
            max(sx * k, 0.4), max(sy * k, 0.4),
            fillColor=_fill_for(b.type), strokeColor=LINE, strokeWidth=0.3,
        ))

    # Размерные цепочки из ядра — те же, что видит клиент в 3D.
    # Горизонтальные цепочки идут ПОД видом, вертикальные — СПРАВА,
    # уровень 0 вплотную, габарит следующей строкой (как на чертеже)
    h_axis, v_axis = AXES[plane]
    for chain in chains or []:
        if chain.axis == h_axis:
            y = oy - 12 - chain.level * 13
            for seg in chain.segments:
                a = ox + (seg.start - h_min) * k
                b = a + seg.size * k
                # Размер, который на бумаге уже подписи, читать нельзя —
                # пропускаем, габарит в цепочке выше всё равно есть
                if b - a >= 12:
                    _dim_line(g, a, y, b, y, seg.label, font=font)
        elif chain.axis == v_axis:
            # Ярусы рисуем только для первой секции: на маленькой
            # проекции пять одинаковых цепочек сливаются в кашу
            if chain.section not in (None, 0):
                continue
            x = ox + w_mm * k + 12 + chain.level * 15
            for seg in chain.segments:
                a = oy + (seg.start - v_min) * k
                b = a + seg.size * k
                if b - a >= 12:
                    _dim_line(g, x, a, x, b, seg.label, vertical=True, font=font)
    g.add(String(size / 2, size - 10, title, fontSize=8,
                 fontName=font, fillColor=LINE, textAnchor="middle"))
    d.add(g)
    return d


def make_views(boxes: list[Box3D], total_width: float,
               lang: str = "ru") -> list[Drawing]:
    """Три проекции в ряд: спереди, сбоку, сверху.

    Размеры берутся из ядра (build_dimensions) — ровно те же цифры,
    что клиент видел на 3D-виде, когда нажимал «Заказать».
    """
    size = total_width / 3 - 6
    chains = build_dimensions(boxes)
    # Шрифт под язык: китайские подписи латинским шрифтом
    # вышли бы квадратиками
    font, _ = fonts_for(lang)
    return [
        _projection(boxes, "front", size, t("view.front", lang),
                    chains, font),
        _projection(boxes, "side", size, t("view.side", lang),
                    chains, font),
        _projection(boxes, "top", size, t("view.top", lang),
                    chains, font),
    ]
