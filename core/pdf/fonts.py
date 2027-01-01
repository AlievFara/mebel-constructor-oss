"""Шрифты PDF: кириллица, латиница и китайский.

ПОЧЕМУ ОТДЕЛЬНЫЙ МОДУЛЬ. Раньше путь к шрифту был зашит намертво:
`C:\\Windows\\Fonts\\arial.ttf`. На своей машине работало, а на боевом
сервере (Linux) первая же покупка документации закончилась бы падением
генерации PDF — файла там нет. Плюс появился китайский, а в Arial
иероглифов нет вообще: клиент из Китая получил бы страницу квадратиков.

КАК УСТРОЕНО. Шрифт ищется по списку кандидатов текущей системы. Для
китайского сначала пробуем системный (Windows: Microsoft YaHei), а если
его нет — берём встроенный в reportlab STSong-Light: он не требует ни
одного файла на диске и потому работает на любом сервере.
"""

import os
import sys

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfbase.ttfonts import TTFont

# Имена, под которыми шрифты регистрируются в reportlab
FONT = "PdfFont"
FONT_BOLD = "PdfFontBold"
FONT_CJK = "PdfFontCJK"

# Кандидаты «обычного» шрифта: (обычный, жирный).
# Порядок = приоритет. Arial и DejaVu покрывают кириллицу, латиницу и
# турменский с узбекским (в них латиница с диакритикой)
_TEXT_CANDIDATES: list[tuple[str, str]] = [
    # Windows
    (r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf"),
    # Linux: почти всегда есть один из двух наборов
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
     "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
     "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
    ("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
     "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"),
    ("/usr/share/fonts/dejavu/DejaVuSans.ttf",
     "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"),
    # macOS
    ("/System/Library/Fonts/Supplemental/Arial.ttf",
     "/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    ("/Library/Fonts/Arial.ttf", "/Library/Fonts/Arial Bold.ttf"),
]

# Китайские шрифты. .ttc — коллекция, из неё берётся первый шрифт
# (subfontIndex=0). Шрифты формата OTF/CFF reportlab не читает, поэтому
# Noto Sans CJK в списке нет — вместо него сработает запасной CID-шрифт
_CJK_CANDIDATES: list[tuple[str, int]] = [
    (r"C:\Windows\Fonts\msyh.ttc", 0),      # Microsoft YaHei
    (r"C:\Windows\Fonts\simsun.ttc", 0),    # SimSun
    (r"C:\Windows\Fonts\simhei.ttf", 0),
    ("/usr/share/fonts/truetype/arphic/uming.ttc", 0),
    ("/System/Library/Fonts/Supplemental/Songti.ttc", 0),
]

# Встроен в reportlab, файлов не требует — страховка для любого сервера
_CJK_BUILTIN = "STSong-Light"

_registered: set[str] = set()


def _first_existing() -> tuple[str, str] | None:
    for regular, bold in _TEXT_CANDIDATES:
        if os.path.exists(regular):
            # Жирного может не быть — тогда обойдёмся обычным
            return regular, (bold if os.path.exists(bold) else regular)
    return None


def _register_text() -> None:
    if FONT in _registered:
        return
    found = _first_existing()
    if not found:
        raise RuntimeError(
            "Не найден шрифт для PDF. Поставьте DejaVu или Liberation: "
            "apt-get install fonts-dejavu-core (Debian/Ubuntu) "
            "или yum install dejavu-sans-fonts (RHEL)")
    regular, bold = found
    pdfmetrics.registerFont(TTFont(FONT, regular))
    pdfmetrics.registerFont(TTFont(FONT_BOLD, bold))
    _registered.add(FONT)


def _register_cjk() -> None:
    """Китайский. Системный шрифт лучше встроенного, но не обязателен."""
    if FONT_CJK in _registered:
        return
    for path, index in _CJK_CANDIDATES:
        if not os.path.exists(path):
            continue
        try:
            pdfmetrics.registerFont(TTFont(FONT_CJK, path, subfontIndex=index))
            _registered.add(FONT_CJK)
            return
        except Exception:      # noqa: BLE001 — битый или CFF-шрифт
            continue
    # Ни одного системного — берём встроенный в reportlab
    pdfmetrics.registerFont(UnicodeCIDFont(_CJK_BUILTIN))
    _registered.add(FONT_CJK)


def fonts_for(lang: str) -> tuple[str, str]:
    """Пара (обычный, жирный) под язык документа.

    Для китайского жирного начертания отдельно не берём: у CID-шрифта
    его нет, а подменять на латинский Arial нельзя — иероглифы пропадут.
    """
    _register_text()
    if lang == "zh":
        _register_cjk()
        name = FONT_CJK if FONT_CJK in _registered else FONT
        if name == FONT_CJK and FONT_CJK not in pdfmetrics.getRegisteredFontNames():
            name = _CJK_BUILTIN
        return name, name
    return FONT, FONT_BOLD


def register_all() -> None:
    """Совместимость: раньше generator сам регистрировал шрифты."""
    _register_text()
