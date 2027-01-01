"""Визуальная карта раскроя в SVG.

Каждый лист — отдельный SVG: контур листа, детали с подписями
(имя + пильный размер), заполнение в заголовке.
"""

from core.cutting.optimizer import CuttingResult, Sheet

SCALE = 0.25          # 1 мм = 0.25 px (лист 2800 -> 700px)
MARGIN = 40           # поля вокруг листа, px
FONT = "Arial, sans-serif"


def _esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def sheet_to_svg(sheet: Sheet, title: str) -> str:
    """Один лист -> SVG-строка."""
    w = sheet.sheet_length * SCALE + 2 * MARGIN
    h = sheet.sheet_width * SCALE + 2 * MARGIN + 30  # +30 на заголовок

    parts_svg: list[str] = []
    for i, part in enumerate(sheet.parts):
        x = MARGIN + part.x * SCALE
        # SVG ось Y вниз — совпадает с раскладкой, оставляем как есть
        y = MARGIN + 30 + part.y * SCALE
        pw = part.length * SCALE
        ph = part.width * SCALE
        # Чередуем оттенки для читаемости
        fill = "#cfe8ff" if i % 2 == 0 else "#e2f3d8"
        label = f"{part.name} {part.length}x{part.width}"
        # Подпись — по центру детали; если деталь узкая, шрифт меньше
        font_size = min(14, max(7, int(min(pw, ph) / 3)))
        parts_svg.append(
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{pw:.1f}" height="{ph:.1f}" '
            f'fill="{fill}" stroke="#333" stroke-width="1"/>'
            f'<text x="{x + pw / 2:.1f}" y="{y + ph / 2:.1f}" '
            f'font-family="{FONT}" font-size="{font_size}" fill="#111" '
            f'text-anchor="middle" dominant-baseline="middle">{_esc(label)}</text>'
        )

    header = (
        f'{_esc(title)} — {sheet.sheet_length}x{sheet.sheet_width}мм, '
        f'заполнение {sheet.used_area_pct()}%'
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" '
        f'viewBox="0 0 {w:.0f} {h:.0f}">'
        f'<rect width="100%" height="100%" fill="white"/>'
        f'<text x="{MARGIN}" y="{MARGIN - 12}" font-family="{FONT}" '
        f'font-size="16" font-weight="bold" fill="#111">{header}</text>'
        f'<rect x="{MARGIN}" y="{MARGIN + 30}" '
        f'width="{sheet.sheet_length * SCALE:.1f}" '
        f'height="{sheet.sheet_width * SCALE:.1f}" '
        f'fill="#f8f8f8" stroke="#000" stroke-width="2"/>'
        + "".join(parts_svg)
        + "</svg>"
    )


def render_cutting_maps(result: CuttingResult) -> list[str]:
    """Все листы -> список SVG-строк (по одному на лист)."""
    svgs: list[str] = []
    for i, sheet in enumerate(result.sheets, 1):
        svgs.append(sheet_to_svg(sheet, f"Лист {i} [{sheet.material_name}]"))
    return svgs


def save_cutting_maps(result: CuttingResult, out_dir: str) -> list[str]:
    """Сохраняет SVG-файлы, возвращает пути."""
    import os

    os.makedirs(out_dir, exist_ok=True)
    paths: list[str] = []
    for i, svg in enumerate(render_cutting_maps(result), 1):
        path = os.path.join(out_dir, f"sheet_{i}.svg")
        with open(path, "w", encoding="utf-8") as f:
            f.write(svg)
        paths.append(path)
    return paths
