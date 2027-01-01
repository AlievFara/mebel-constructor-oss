"""Демо ядра: параметры шкафа -> деталировка -> раскрой -> смета.

Запуск: python demo.py
"""

from core.cutting.optimizer import optimize_cutting
from core.models.material import EdgeType
from core.models.wardrobe import WardrobeParams, build_wardrobe

# Пример: шкаф 2000x2400x600, 3 секции, штанга в первой
params = WardrobeParams(
    width=2000,
    height=2400,
    depth=600,
    sections=3,
    shelves_per_section=[1, 5, 5],
    rods=[{"section": 0, "below_shelf": 1}],
    doors=3,
    base_height=80,
)

product = build_wardrobe(params)

print(f"=== {product.name} ===\n")

print("--- ДЕТАЛИРОВКА ---")
print(f"{'Деталь':<22} {'Длина':>6} {'Ширина':>7} {'Кол-во':>7}  Распил")
for panel in product.panels:
    saw_l, saw_w = panel.saw_size()
    print(
        f"{panel.name:<22} {panel.length:>6} {panel.width:>7} "
        f"{panel.quantity:>7}  {saw_l:.1f} x {saw_w:.1f}"
    )

print(f"\nПлощадь деталей: {product.total_area_m2():.2f} м²")
edges = product.total_edges_m()
for edge_type, meters in edges.items():
    label = {"thin": "0.4мм", "thick": "2мм"}[edge_type.value]
    print(f"Кромка {label}: {meters:.1f} пог.м")

print("\n--- ФУРНИТУРА ---")
for f in product.fittings:
    print(f"{f.name:<35} {f.quantity:>4} {f.unit}")

print("\n--- РАСКРОЙ ---")
result = optimize_cutting(product.panels)
for name, count in result.sheets_by_material().items():
    print(f"{name}: {count} лист(а)")
for i, sheet in enumerate(result.sheets, 1):
    print(f"  Лист {i} [{sheet.material_name}] — заполнение {sheet.used_area_pct()}%")

# Примерная смета по материалам
print("\n--- ПРИМЕРНАЯ СМЕТА ---")
material_cost = 0
prices = {"ЛДСП 16мм": 450_000, "ХДФ 4мм (задник)": 120_000}
for name, count in result.sheets_by_material().items():
    cost = prices.get(name, 0) * count
    material_cost += cost
    print(f"{name}: {count} x {prices.get(name, 0):,} = {cost:,} сум")
fittings_cost = sum(f.quantity * f.price_per_unit for f in product.fittings)
print(f"Фурнитура: {fittings_cost:,} сум")
print(f"ИТОГО материалы: {material_cost + fittings_cost:,} сум")

# SVG-карты и PDF-документация
from core.cutting.svg_map import save_cutting_maps
from core.pdf.generator import generate_pdf

maps = save_cutting_maps(result, "output/maps")
pdf = generate_pdf(product, result, "output/project.pdf", prices)
print(f"\nSVG-карты: {len(maps)} шт -> output/maps/")
print(f"PDF: {pdf}")
