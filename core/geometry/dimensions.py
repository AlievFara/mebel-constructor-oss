"""Размерные цепочки для чертежа: габариты + размеры каждой секции.

ЗАЧЕМ отдельный модуль: размеры на 3D-виде и в PDF-проекциях обязаны
совпадать до миллиметра. Если считать их дважды — в Scene.tsx и в
views.py — они рано или поздно разъедутся, и мастер получит один
размер на экране, другой в документации. Поэтому цепочки строятся
ОДИН раз здесь, из той же геометрии Box3D, а клиенты только рисуют.

Цепочка — это ряд размеров вдоль одной оси, как на чертеже:
    |‹—337—›|‹—337—›|‹—337—›|      уровень 0: по секциям
    |‹————— 1075 —————————›|       уровень 1: габарит

Уровень (level) — насколько далеко цепочку отодвинуть от изделия:
0 — вплотную, 1 — следующей строкой, и так далее.
"""

from typing import Literal

from pydantic import BaseModel

from core.geometry.wardrobe3d import Box3D

# Толще этого горизонталь считается не полкой, а объёмным телом
# (ящиком, техникой) — в цепочку ярусов такое не берём
MAX_PANEL_T = 30

# Служебные и «мягкие» объекты в размерах не участвуют: подсветка,
# наполнение, зоны кликов размерами не описывают
DIM_SKIP = {"zone", "sink", "light", "accessory", "rod", "trim"}


class DimSegment(BaseModel):
    """Один размер в цепочке."""

    start: float   # начало по оси цепочки, мм
    size: int      # сам размер, мм
    label: str     # что писать (обычно size, но бывает «4+560»)


class DimChain(BaseModel):
    """Ряд размеров вдоль одной оси."""

    axis: Literal["x", "y", "z"]
    level: int = 0
    # К какой секции относится цепочка ярусов (None = общая)
    section: int | None = None
    segments: list[DimSegment]
    # Ряд гарнитура — проставляет фронт, ядро считает одно изделие
    row: str | None = None


def _bounds(boxes: list[Box3D]) -> tuple[float, float, float, float, float, float]:
    """Габаритная коробка изделия по всем видимым деталям."""
    vis = [b for b in boxes if b.type not in ("zone", "sink")]
    if not vis:
        vis = boxes
    return (
        min(b.x for b in vis), max(b.x + b.sx for b in vis),
        min(b.y for b in vis), max(b.y + b.sy for b in vis),
        min(b.z for b in vis), max(b.z + b.sz for b in vis),
    )


def _seg(start: float, size: float, label: str | None = None) -> DimSegment:
    n = int(round(size))
    return DimSegment(start=round(start, 1), size=n, label=label or str(n))


def _section_chain(boxes: list[Box3D]) -> DimChain | None:
    """Ширины секций в свету — то, что заказчик видит как «ячейки».

    Берём объёмы секций (type=zone): это точные границы секции,
    посчитанные ядром. У изделий без секций (стол, стул) цепочки нет.
    """
    zones = sorted(
        (b for b in boxes if b.type == "zone"), key=lambda b: b.x)
    if len(zones) < 2:
        return None
    return DimChain(
        axis="x", level=0,
        segments=[_seg(z.x, z.sx) for z in zones],
    )


def _tier_chains(boxes: list[Box3D]) -> list[DimChain]:
    """Высоты ярусов ВНУТРИ каждой секции (просветы между полками).

    Мастеру и клиенту важен не «шкаф 2400», а «полка на 337» — по этим
    числам проверяют, влезет ли книга или коробка.
    """
    zones = sorted(
        (b for b in boxes if b.type == "zone"), key=lambda b: b.x)
    chains: list[DimChain] = []
    for z in zones:
        # Горизонтали, пересекающие эту секцию по ширине: полки,
        # разделители ящиков, дно антресоли, а также крыша и дно
        # корпуса (у них section = None, они общие для блока)
        edges: list[tuple[float, float]] = []
        for b in boxes:
            if b.type != "panel" or b.sy > MAX_PANEL_T:
                continue
            # Горизонталь должна реально накрывать секцию, а не
            # задевать её краем
            overlap = min(b.x + b.sx, z.x + z.sx) - max(b.x, z.x)
            if overlap < z.sx * 0.5:
                continue
            edges.append((b.y, b.sy))
        # Границы самой секции — как крышка снизу и сверху, если
        # горизонталей там не оказалось (открытая гардеробная)
        edges.append((z.y - MAX_PANEL_T, MAX_PANEL_T))
        edges.append((z.y + z.sy, MAX_PANEL_T))
        # Ящики меряем поштучно: «зона ящиков 600» ни о чём не говорит,
        # а «три по 200» — это то, что клиент видит и проверяет
        drawers = sorted(
            (b for b in boxes
             if b.type == "drawer" and b.section == z.section),
            key=lambda b: b.y)
        edges = sorted(set(edges))
        gaps: list[DimSegment] = []
        for (y0, t0), (y1, _t1) in zip(edges, edges[1:]):
            gap = y1 - (y0 + t0)
            # Пустоты меньше 20мм — это стык деталей, а не ярус
            if gap < 20:
                continue
            # Если просвет занят ящиками — показываем их высоты
            inside = [d for d in drawers
                      if d.y >= y0 + t0 - 4 and d.y + d.sy <= y1 + 4]
            if inside:
                # Фасад ящика на 4мм меньше проёма (зазоры сверху и
                # снизу) — возвращаем проёмный размер, его и режут
                gaps.extend(_seg(d.y - 2, d.sy + 4) for d in inside)
                continue
            gaps.append(_seg(y0 + t0, gap))
        if gaps:
            chains.append(DimChain(
                axis="y", level=0, section=z.section, segments=gaps))
    return chains


def build_dimensions(boxes: list[Box3D]) -> list[DimChain]:
    """Все размерные цепочки изделия.

    Порядок сознательный: сначала подробные цепочки (уровень 0),
    затем габариты (уровень 1) — так их и рисуют на чертеже.
    """
    if not boxes:
        return []
    x0, x1, y0, y1, z0, z1 = _bounds(boxes)
    chains: list[DimChain] = []

    sections = _section_chain(boxes)
    if sections:
        chains.append(sections)
    chains.extend(_tier_chains(boxes))

    # Габариты. Уровень 1, если под ними уже есть подробная цепочка
    chains.append(DimChain(
        axis="x", level=1 if sections else 0,
        segments=[_seg(x0, x1 - x0)],
    ))
    chains.append(DimChain(
        axis="y", level=1,
        segments=[_seg(y0, y1 - y0)],
    ))

    # Глубина. Если есть накладной задник, показываем состав —
    # «4+560»: мастер сразу видит, что 560 это корпус, а не общий
    # размер с задником (частая ошибка при заказе распила)
    back = next((b for b in boxes if b.type == "back"), None)
    depth = z1 - z0
    label = None
    if back and back.sz < depth:
        label = f"{int(round(back.sz))}+{int(round(depth - back.sz))}"
    chains.append(DimChain(
        axis="z", level=0,
        segments=[_seg(z0, depth, label)],
    ))
    return chains
