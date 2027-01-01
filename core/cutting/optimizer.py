"""Оптимизатор раскроя: упаковка деталей в листы.

Использует rectpack (гильотинный алгоритм). Учитывает:
- пропил пилы (kerf) — добавляется к каждой детали;
- направление текстуры — если материал текстурный, вращение запрещено.
"""

from collections import defaultdict

from pydantic import BaseModel
from rectpack import PackingMode, SORT_AREA, SORT_LSIDE, guillotine, newPacker

from core.models.material import Material
from core.models.panel import Panel

KERF = 4  # ширина пропила пилы, мм


class PlacedPart(BaseModel):
    """Деталь, размещённая на листе."""

    name: str
    x: int
    y: int
    length: int  # по оси X листа
    width: int   # по оси Y листа


class Sheet(BaseModel):
    """Один лист раскроя."""

    material_name: str
    sheet_length: int
    sheet_width: int
    parts: list[PlacedPart]

    def used_area_pct(self) -> float:
        """Процент полезного использования листа."""
        used = sum(p.length * p.width for p in self.parts)
        return round(100 * used / (self.sheet_length * self.sheet_width), 1)


class CuttingResult(BaseModel):
    """Итог раскроя по всем материалам."""

    sheets: list[Sheet]

    def sheets_by_material(self) -> dict[str, int]:
        counts: dict[str, int] = defaultdict(int)
        for s in self.sheets:
            counts[s.material_name] += 1
        return dict(counts)


# Стратегии упаковки: перебираем и выбираем лучшую по числу листов,
# при равенстве — по заполнению последнего листа (обрезок крупнее).
_STRATEGIES = [
    (guillotine.GuillotineBafSas, SORT_AREA),
    (guillotine.GuillotineBafSas, SORT_LSIDE),
    (guillotine.GuillotineBssfSas, SORT_AREA),
    (guillotine.GuillotineBssfSas, SORT_LSIDE),
    (guillotine.GuillotineBlsfSas, SORT_AREA),
    (guillotine.GuillotineBafLas, SORT_LSIDE),
]


def _pack_material(
    material: Material, group: list[Panel]
) -> list[Sheet]:
    """Упаковывает детали одного материала лучшей из стратегий."""
    # Детали: пильный размер + пропил
    rects: list[tuple[int, int, int]] = []  # (l, w, rid)
    rid_names: dict[int, str] = {}
    rid = 0
    for panel in group:
        saw_l, saw_w = panel.saw_size()
        for _ in range(panel.quantity):
            rects.append((int(saw_l + KERF), int(saw_w + KERF), rid))
            rid_names[rid] = panel.name
            rid += 1

    best: list[Sheet] | None = None
    best_key: tuple[int, float] | None = None

    for algo, sort in _STRATEGIES:
        packer = newPacker(
            mode=PackingMode.Offline,
            pack_algo=algo,
            sort_algo=sort,
            rotation=not material.grain_matters,  # текстурный ЛДСП не вращаем
        )
        for l, w, r in rects:
            packer.add_rect(l, w, rid=r)
        for _ in range(max(1, len(rects))):
            packer.add_bin(material.sheet_length, material.sheet_width)
        packer.pack()

        packed = sum(len(b) for b in packer)
        if packed != len(rects):
            continue  # стратегия не уместила все детали

        sheets = [
            Sheet(
                material_name=material.name,
                sheet_length=material.sheet_length,
                sheet_width=material.sheet_width,
                parts=[
                    PlacedPart(
                        name=rid_names[rect.rid],
                        x=rect.x,
                        y=rect.y,
                        length=rect.width - KERF,   # rectpack: width по X
                        width=rect.height - KERF,
                    )
                    for rect in bin_
                ],
            )
            for bin_ in packer
            if len(bin_)
        ]
        # Меньше листов лучше; при равенстве — последний лист заполнен меньше
        # (значит обрезок больше и полезнее)
        key = (len(sheets), sheets[-1].used_area_pct())
        if best_key is None or key < best_key:
            best, best_key = sheets, key

    if best is None:
        raise ValueError(
            f"{material.name}: не удалось разместить все детали. "
            "Возможно, деталь больше листа."
        )
    return best


def optimize_cutting(panels: list[Panel]) -> CuttingResult:
    """Раскладывает панели по листам, отдельно для каждого материала."""
    by_material: dict[str, tuple[Material, list[Panel]]] = {}
    for panel in panels:
        key = panel.material.name
        by_material.setdefault(key, (panel.material, []))[1].append(panel)

    all_sheets: list[Sheet] = []
    for material, group in by_material.values():
        all_sheets.extend(_pack_material(material, group))
    return CuttingResult(sheets=all_sheets)
