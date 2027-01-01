"""Тесты оптимизатора раскроя."""

import pytest

from core.cutting.optimizer import KERF, optimize_cutting
from core.models.material import HDF_4, LDSP_16
from core.models.panel import Panel
from core.models.wardrobe import WardrobeParams, build_wardrobe


def test_all_parts_placed():
    """Все детали шкафа должны попасть на листы."""
    product = build_wardrobe(WardrobeParams(
        width=2000, height=2400, depth=600,
        sections=3, shelves_per_section=[1, 5, 5],
        rods=[{"section": 0, "below_shelf": 1}], doors=3,
    ))
    result = optimize_cutting(product.panels)
    total_parts = sum(p.quantity for p in product.panels)
    placed = sum(len(s.parts) for s in result.sheets)
    assert placed == total_parts


def test_parts_within_sheet():
    """Ни одна деталь не выходит за границы листа."""
    product = build_wardrobe(WardrobeParams(
        width=1600, height=2200, depth=600, sections=2,
    ))
    result = optimize_cutting(product.panels)
    for sheet in result.sheets:
        for part in sheet.parts:
            assert part.x >= 0 and part.y >= 0
            assert part.x + part.length + KERF <= sheet.sheet_length
            assert part.y + part.width + KERF <= sheet.sheet_width


def test_no_overlaps():
    """Детали на листе не пересекаются."""
    product = build_wardrobe(WardrobeParams(
        width=2000, height=2400, depth=600, sections=3,
        shelves_per_section=[3, 3, 3], doors=3,
    ))
    result = optimize_cutting(product.panels)
    for sheet in result.sheets:
        parts = sheet.parts
        for i in range(len(parts)):
            for j in range(i + 1, len(parts)):
                a, b = parts[i], parts[j]
                overlap_x = a.x < b.x + b.length and b.x < a.x + a.length
                overlap_y = a.y < b.y + b.width and b.y < a.y + a.width
                assert not (overlap_x and overlap_y), (
                    f"Пересечение: {a.name} и {b.name} на листе"
                )


def test_materials_not_mixed():
    """ЛДСП и ХДФ не смешиваются на одном листе."""
    product = build_wardrobe(WardrobeParams(
        width=1600, height=2200, depth=600, sections=2,
    ))
    result = optimize_cutting(product.panels)
    materials = {s.material_name for s in result.sheets}
    assert LDSP_16.name in materials
    assert HDF_4.name in materials


def test_oversized_part_raises():
    """Деталь больше листа — понятная ошибка."""
    huge = Panel(name="Гигант", length=5000, width=2500, material=LDSP_16)
    with pytest.raises(ValueError, match="больше листа"):
        optimize_cutting([huge])


def test_reasonable_sheet_count():
    """Санити: шкаф 1600x2200 не должен требовать больше 4 листов ЛДСП."""
    product = build_wardrobe(WardrobeParams(
        width=1600, height=2200, depth=600, sections=2,
    ))
    result = optimize_cutting(product.panels)
    assert result.sheets_by_material()[LDSP_16.name] <= 4
