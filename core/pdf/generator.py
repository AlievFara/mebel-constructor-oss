"""Генерация PDF-документации на изделие.

Состав документа:
1. Титул: название, габариты, дата.
2. Деталировка: таблица панелей с пильными размерами и кромкой.
3. Фурнитура.
4. Карты раскроя (рисуются напрямую в PDF).
5. Смета по материалам.

Кириллица: регистрируем системный Arial (Windows).
"""

import os
from datetime import date

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.lib.styles import ParagraphStyle
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.platypus.flowables import Flowable

from core.cutting.optimizer import CuttingResult
from core.i18n import t, translate_name
from core.i18n.decor import translate_decor
from core.i18n.texts import product_name
from core.pdf.fonts import FONT, FONT_BOLD, fonts_for
from core.models.material import EDGE_THICKNESS, EdgeType
from core.models.product import Product
from core.pdf.views import make_views

# Шрифты живут в core/pdf/fonts.py: путь ищется по системе, а для
# китайского берётся отдельный шрифт с иероглифами


def _edge_label(e: EdgeType) -> str:
    return {"none": "—", "thin": "0.4", "thick": "2"}[e.value]


def _edges_str(panel) -> str:
    """Кромка в формате Д1/Д2/Ш1/Ш2."""
    e = panel.edges
    return (
        f"{_edge_label(e.length_1)}/{_edge_label(e.length_2)}/"
        f"{_edge_label(e.width_1)}/{_edge_label(e.width_2)}"
    )


class SheetDrawing(Flowable):
    """Карта одного листа, отрисованная средствами reportlab."""

    def __init__(self, sheet, title: str, avail_width: float,
                 lang: str = "ru", font: str = FONT,
                 font_bold: str = FONT_BOLD):
        super().__init__()
        self.sheet = sheet
        self.title = title
        self.scale = avail_width / sheet.sheet_length
        self.width = avail_width
        self.height = sheet.sheet_width * self.scale + 18
        # Названия деталей прямо на карте раскроя: мастер режет по ним,
        # значит и они должны быть на его языке
        self.lang = lang
        self.font = font
        self.font_bold = font_bold

    def draw(self):
        c = self.canv
        s = self.scale
        sh = self.sheet
        # Заголовок
        c.setFont(self.font_bold, 9)
        c.drawString(0, self.height - 10, self.title)
        # Лист
        top = self.height - 18
        c.setStrokeColor(colors.black)
        c.setFillColor(colors.whitesmoke)
        c.rect(0, top - sh.sheet_width * s, sh.sheet_length * s, sh.sheet_width * s,
               stroke=1, fill=1)
        # Детали
        for i, part in enumerate(sh.parts):
            x = part.x * s
            y = top - (part.y + part.width) * s  # PDF ось Y вверх
            w = part.length * s
            h = part.width * s
            c.setFillColor(colors.Color(0.81, 0.91, 1) if i % 2 == 0
                           else colors.Color(0.89, 0.95, 0.85))
            c.rect(x, y, w, h, stroke=1, fill=1)
            c.setFillColor(colors.black)
            font_size = max(3.5, min(7, h / 3, w / 12))
            c.setFont(self.font, font_size)
            label = (f"{translate_name(part.name, self.lang)} "
                     f"{part.length}x{part.width}")
            c.drawCentredString(x + w / 2, y + h / 2 - font_size / 3, label)


def generate_pdf(
    product: Product,
    cutting: CuttingResult,
    out_path: str,
    material_prices: dict[str, int] | None = None,
    geometry: list | None = None,
    audience: str = "master",
    profile=None,
    lang: str = "ru",
) -> str:
    """Собирает PDF, возвращает путь к файлу.

    audience="client" — документация, которую покупает клиент:
    чертежи, размеры, деталировка и ИТОГОВАЯ цена. Раскроя листов
    и разбора себестоимости там нет: это знание мастера, за него
    клиент и платит.
    audience="master" — рабочий комплект: плюс карты раскроя и
    полная смета по расценкам конкретного мастера.
    """
    # Шрифт под язык документа: латиница иероглифы не нарисует
    font, font_bold = fonts_for(lang)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)

    doc = SimpleDocTemplate(
        out_path, pagesize=A4,
        leftMargin=15 * mm, rightMargin=15 * mm,
        topMargin=15 * mm, bottomMargin=15 * mm,
        title=product_name(product.name, lang),
    )
    avail = doc.width

    h1 = ParagraphStyle("h1", fontName=font_bold, fontSize=18, spaceAfter=6)
    h2 = ParagraphStyle("h2", fontName=font_bold, fontSize=13, spaceBefore=10,
                        spaceAfter=4)
    body = ParagraphStyle("body", fontName=font, fontSize=10)

    story: list = []

    # --- 1. Титул ---
    story.append(Paragraph(product_name(product.name, lang), h1))
    story.append(Paragraph(
        f"{t('pdf.dims', lang)}: {product.width} x {product.height} x "
        f"{product.depth} мм<br/>"
        f"{t('pdf.date', lang)}: {date.today().isoformat()}<br/>"
        f"{t('pdf.area', lang)}: {product.total_area_m2():.2f} "
        f"{t('unit.m2', lang)}",
        body,
    ))
    story.append(Spacer(1, 4 * mm))

    # --- 1.1 Чертёжные проекции: клиент и мастер ВИДЯТ изделие ---
    if geometry:
        story.append(Paragraph(t("pdf.overview", lang), h2))
        views = make_views(geometry, avail, lang)
        vt = Table([views], colWidths=[avail / 3] * 3)
        vt.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ]))
        story.append(vt)
        story.append(Spacer(1, 5 * mm))

    # --- 2. Деталировка ---
    story.append(Paragraph(t("pdf.parts", lang), h2))
    rows = [[t("col.no", lang), t("col.part", lang),
             t("col.material", lang), t("col.size", lang),
             t("col.saw", lang), t("col.qty", lang),
             t("col.edge", lang)]]
    for i, p in enumerate(product.panels, 1):
        saw_l, saw_w = p.saw_size()
        rows.append([
            str(i), translate_name(p.name, lang),
            translate_decor(p.material.name, lang),
            f"{p.length} x {p.width}",
            f"{saw_l:g} x {saw_w:g}",
            str(p.quantity), _edges_str(p),
        ])
    table = Table(rows, colWidths=[9 * mm, 42 * mm, 32 * mm, 30 * mm,
                                   32 * mm, 14 * mm, None])
    table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, 0), font_bold),
        ("FONTNAME", (0, 1), (-1, -1), font),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
        ("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.9, 0.9, 0.9)),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(table)
    story.append(Paragraph(
        t("pdf.edge_note", lang), body))

    edges = product.total_edges_m()
    if edges:
        lines = [
            f"{t('pdf.edge_total', lang)} "
            f"{'0.4мм' if e is EdgeType.THIN else '2мм'}: {m:.1f} "
            f"{t('unit.m', lang)}"
            for e, m in edges.items()
        ]
        story.append(Paragraph("<br/>".join(lines), body))

    # --- 3. Фурнитура ---
    story.append(Paragraph(t("pdf.fittings", lang), h2))
    rows = [[t("col.name", lang), t("col.qty", lang), t("col.unit", lang)]]
    rows += [[translate_name(f.name, lang), str(f.quantity), f.unit]
             for f in product.fittings]
    table = Table(rows, colWidths=[100 * mm, 25 * mm, 20 * mm])
    table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, 0), font_bold),
        ("FONTNAME", (0, 1), (-1, -1), font),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
        ("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.9, 0.9, 0.9)),
    ]))
    story.append(table)

    # --- 4. Карты раскроя — ТОЛЬКО мастеру ---
    # Раскладка деталей по листам это ноу-хау цеха: по ней видно,
    # сколько материала уходит и где мастер экономит. Клиенту она
    # не нужна и не должна попадать в его документацию
    if audience == "master":
        story.append(PageBreak())
        story.append(Paragraph(t("pdf.cutting", lang), h2))
    for i, sheet in enumerate(cutting.sheets, 1):
        title = (f"{t('pdf.sheet', lang)} {i} [{sheet.material_name}] "
                 f"{sheet.sheet_length}x{sheet.sheet_width}мм, "
                 f"{t('pdf.fill', lang)} {sheet.used_area_pct()}%")
        if audience == "master":
            story.append(SheetDrawing(sheet, title, avail, lang,
                                      font, font_bold))
            story.append(Spacer(1, 4 * mm))

    # --- 5. Смета. Клиенту — итог, мастеру — полный разбор ---
    if material_prices:
        from core.models.pricing import full_estimate, get_profile

        pr = profile or get_profile(None)
        materials_base = sum(
            material_prices.get(name, 0) * count
            for name, count in cutting.sheets_by_material().items()
        )
        fittings_base = sum(
            f.quantity * f.price_per_unit for f in product.fittings)
        fe = full_estimate(product, materials_base, fittings_base, pr)

        if audience == "client":
            # Клиент платит за изделие целиком. Разбирать при нём
            # «листы по 450 000» — прямой путь к торгу и к тому,
            # что работа мастера обесценится
            story.append(Paragraph(t("pdf.price", lang), h2))
            rows = [
                [t("pdf.product", lang),
                 product_name(product.name, lang)],
                [t("pdf.master", lang), pr.master_name],
                [t("pdf.price_full", lang),
                 f"{fe.total:,} {t('unit.sum', lang)}".replace(",", " ")],
            ]
            table = Table(rows, colWidths=[95 * mm, 65 * mm])
            table.setStyle(TableStyle([
                ("FONTNAME", (0, 0), (-1, -1), font),
                ("FONTNAME", (0, -1), (-1, -1), font_bold),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                ("BACKGROUND", (0, -1), (-1, -1),
                 colors.Color(0.93, 0.95, 0.99)),
            ]))
            story.append(table)
            story.append(Spacer(1, 3 * mm))
            story.append(Paragraph(
                t("pdf.price_note", lang), body))
            doc.build(story)
            return out_path

        story.append(Paragraph(f"{t('pdf.estimate', lang)}: {pr.master_name}", h2))
        rows = [[t("col.item", lang), t("col.qty", lang),
                 t("col.price", lang), t("col.sum", lang)]]
        for name, count in cutting.sheets_by_material().items():
            price = material_prices.get(name, 0)
            rows.append([translate_decor(name, lang),
                         f"{count} {t('unit.sheet', lang)}",
                         f"{price:,}",
                         f"{price * count:,}"])
        rows.append([t("pdf.fittings_all", lang), "", "",
                     f"{fe.fittings:,}"])
        if fe.works:
            works_label = t("pdf.works", lang)
            rows.append([works_label, "", "", ""])
            for w in fe.works:
                rows.append([
                    f"   {translate_name(w.name, lang)}",
                    f"{w.quantity} {w.unit}",
                    f"{w.unit_price:,}", f"{w.cost:,}",
                ])
        rows.append([t("pdf.cost", lang), "", "", f"{fe.cost:,}"])
        if fe.margin:
            rows.append([f"{t('pdf.margin', lang)} {fe.margin_pct}%",
                         "", "",
                         f"{fe.margin:,}"])
        rows.append([t("pdf.total", lang), "", "",
                     f"{fe.total:,} {t('unit.sum', lang)}"])

        table = Table(rows, colWidths=[70 * mm, 25 * mm, 30 * mm, 35 * mm])
        style = [
            ("FONTNAME", (0, 0), (-1, 0), font_bold),
            ("FONTNAME", (0, 1), (-1, -1), font),
            ("FONTNAME", (0, -1), (-1, -1), font_bold),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
            ("BACKGROUND", (0, 0), (-1, 0), colors.Color(0.9, 0.9, 0.9)),
            ("BACKGROUND", (0, -1), (-1, -1), colors.Color(0.93, 0.95, 0.99)),
        ]
        # Заголовок блока работ выделяем, чтобы смета читалась
        for i, row in enumerate(rows):
            if row[0] == works_label:
                style.append(("FONTNAME", (0, i), (-1, i), font_bold))
                style.append(("BACKGROUND", (0, i), (-1, i),
                              colors.Color(0.96, 0.96, 0.96)))
        table.setStyle(TableStyle(style))
        story.append(table)

    doc.build(story)
    return out_path
