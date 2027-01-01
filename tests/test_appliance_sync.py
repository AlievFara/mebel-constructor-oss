"""Правила техники на фронте обязаны совпадать с ядром.

ПОЧЕМУ ЭТОТ ТЕСТ СУЩЕСТВУЕТ: зазоры вокруг приборов лежали двумя
копиями — в ядре и отдельно на фронте. Копии разошлись: на фронте
не было поля `front` (выступ фасада), и техника рисовалась
заподлицо с мебелью, хотя ядро считало иначе. Симптомы у клиента:
холодильник налезает на навесной шкаф, столешница не сходится над
плитой, приборы смещаются друг относительно друга.

Компилятор такое не ловит — ни Python, ни TypeScript, ни любой
другой: с точки зрения типов оба файла корректны. Ловит только
сверка значений, и она здесь.

Если тест упал — не правь .generated.ts руками, запусти:
    python tools/gen_appliance_rules.py
"""

import re
import subprocess
import sys
from pathlib import Path

from core.models.appliance_gaps import APPLIANCE_GAPS, DEFAULT_GAP

ROOT = Path(__file__).resolve().parent.parent
GENERATED = ROOT / "web" / "src" / "applianceRules.generated.ts"
RULES_TS = ROOT / "web" / "src" / "applianceRules.ts"


def test_сгенерированный_файл_на_месте():
    """Без него фронт не соберётся."""
    assert GENERATED.exists(), (
        "Нет applianceRules.generated.ts — "
        "запусти python tools/gen_appliance_rules.py"
    )


def test_генератор_совпадает_с_файлом():
    """--check возвращает 1, если фронт отстал от ядра."""
    result = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "gen_appliance_rules.py"),
         "--check"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    assert result.returncode == 0, (
        f"Правила техники разошлись с ядром:\n{result.stdout}{result.stderr}"
    )


def _parse_gaps_from_ts() -> dict[str, dict[str, int]]:
    """Вытащить числа из сгенерированного TS обратно в Python.

    Разбираем именно текст файла, а не свою же память о нём:
    тест должен видеть то, что реально прочитает сборщик фронта.
    """
    text = GENERATED.read_text(encoding="utf-8")
    block = re.search(
        r"APPLIANCE_GAPS:\s*Record<ApplianceType,\s*Gap>\s*=\s*\{(.*?)\n\};",
        text, re.S,
    )
    assert block, "В generated.ts не найден блок APPLIANCE_GAPS"
    out: dict[str, dict[str, int]] = {}
    for name, side, top, front in re.findall(
        r"(\w+):\s*\{\s*side:\s*(-?\d+),\s*top:\s*(-?\d+),"
        r"\s*front:\s*(-?\d+)\s*\}",
        block.group(1),
    ):
        out[name] = {"side": int(side), "top": int(top), "front": int(front)}
    return out


def test_каждый_прибор_совпадает_числом():
    """Поимённая сверка значений, а не только текста файла."""
    ts = _parse_gaps_from_ts()
    assert set(ts) == set(APPLIANCE_GAPS), (
        f"Набор приборов разный: ядро {sorted(APPLIANCE_GAPS)}, "
        f"фронт {sorted(ts)}"
    )
    for name, gap in APPLIANCE_GAPS.items():
        assert ts[name]["side"] == gap.side, f"{name}: side разошёлся"
        assert ts[name]["top"] == gap.top, f"{name}: top разошёлся"
        assert ts[name]["front"] == gap.front, f"{name}: front разошёлся"


def test_выступ_фасада_доехал_до_фронта():
    """Тот самый потерянный `front` — холодильник и плита.

    Именно его отсутствие двигало технику относительно мебели.
    """
    ts = _parse_gaps_from_ts()
    assert ts["fridge"]["front"] == 10, "У холодильника пропал выступ фасада"
    assert ts["stove"]["front"] == 5, "У плиты пропал выступ фасада"


def test_фронт_не_держит_своих_чисел():
    """В applianceRules.ts не должно быть второго списка зазоров.

    Файл с функциями обязан импортировать числа, а не объявлять их:
    любое собственное объявление — начало новой рассинхронизации.
    """
    text = RULES_TS.read_text(encoding="utf-8")
    assert "side:" not in text, (
        "В applianceRules.ts снова появились числа зазоров — "
        "их место в ядре, фронт получает их генератором"
    )


def test_значения_по_умолчанию_совпадают():
    text = GENERATED.read_text(encoding="utf-8")
    m = re.search(
        r"DEFAULT_GAP:\s*Gap\s*=\s*\{\s*side:\s*(-?\d+),\s*top:\s*(-?\d+),"
        r"\s*front:\s*(-?\d+)\s*\}",
        text,
    )
    assert m, "В generated.ts не найден DEFAULT_GAP"
    assert int(m.group(1)) == DEFAULT_GAP.side
    assert int(m.group(2)) == DEFAULT_GAP.top
    assert int(m.group(3)) == DEFAULT_GAP.front


# --- Математика выступа фасада ---
# Формула applRect() из web/src/applianceRules.ts повторена здесь
# намеренно: TypeScript на этой машине не выполнить, а проверить
# геометрию надо ЧИСЛАМИ, а не глазами. Если формулу на фронте
# поменяют — этот тест не заметит, но инварианты ниже описывают,
# каким обязан быть результат, и служат спецификацией.

_DIRS = {0: (0, 1), 90: (1, 0), 180: (0, -1), 270: (-1, 0)}


def _appl_rect(x, z, w, d, rot, front):
    """Порт applRect(): прямоугольник прибора с выступом фасада."""
    hx, hz = (w / 2, d / 2) if rot % 180 == 0 else (d / 2, w / 2)
    if not front:
        return x, z, hx, hz
    dx, dz = _DIRS[rot % 360]
    return (x + dx * front / 2, z + dz * front / 2,
            hx + abs(dx) * front / 2, hz + abs(dz) * front / 2)


def test_выступ_не_двигает_заднюю_грань():
    """Прибор прижат к стене задом — выступ растёт только вперёд.

    Если бы выступ раздувал габарит симметрично, холодильник
    «влезал» бы в стену на 5мм, и мастер получил бы нишу уже
    нужной. Проверяем все четыре разворота.
    """
    w, d, front = 600, 620, 10
    for rot, (dx, dz) in _DIRS.items():
        x, z, hx, hz = _appl_rect(0, 0, w, d, rot, front)
        # Работаем по той оси, вдоль которой смотрит фасад
        pos, half, sign = (z, hz, dz) if dz else (x, hx, dx)
        # Габарит вдоль оси взгляда: до выступа было d, стало d+front
        assert half * 2 == d + front, (
            f"rot={rot}: глубина с выступом {half * 2}, ждали {d + front}")
        # Задняя грань — против взгляда, на d/2 от исходного центра.
        # Знак зависит от разворота: при rot=0 это -310, при 180 +310
        back = pos - sign * half
        assert back == -sign * d / 2, (
            f"rot={rot}: задняя грань уехала на {back}, "
            f"ждали {-sign * d / 2}")
        # Передняя грань ушла вперёд ровно на front
        front_edge = pos + sign * half
        assert front_edge == sign * (d / 2 + front), (
            f"rot={rot}: перед на {front_edge}, "
            f"ждали {sign * (d / 2 + front)}")


def test_поперёк_взгляда_выступ_ничего_не_меняет():
    """Выступ фасада — только по глубине, ширина прибора та же."""
    w, d, front = 600, 620, 10
    for rot, (dx, _) in _DIRS.items():
        _, _, hx, hz = _appl_rect(0, 0, w, d, rot, front)
        across = hx * 2 if not dx else hz * 2
        assert across == w, (
            f"rot={rot}: ширина стала {across}, ждали {w}")


def test_без_выступа_прямоугольник_прежний():
    """Посудомойка, стиралка, вытяжка (front=0) не должны сдвинуться."""
    for rot in _DIRS:
        assert _appl_rect(100, -50, 600, 620, rot, 0)[:2] == (100, -50)


def test_холодильник_рядом_со_шкафом_не_налезает():
    """Тот самый баг: шкаф, поставленный вплотную, перекрывался.

    Холодильник глубиной 620 с выступом 10 занимает 630. Шкаф,
    чья передняя грань стоит на 625 от стены, обязан считаться
    столкнувшимся — раньше выступ терялся и столкновения не было.
    """
    front = APPLIANCE_GAPS["fridge"].front
    _, z, _, hz = _appl_rect(0, 0, 600, 620, 0, front)
    fridge_front = z + hz
    assert fridge_front == 320, f"перед холодильника {fridge_front}"
    # Шкаф с передней гранью на 315 — внутри выступа, это пересечение
    assert fridge_front > 315, "выступ холодильника перестал учитываться"
