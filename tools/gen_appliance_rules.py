"""Генерация правил встраивания техники для фронта из ядра.

ЗАЧЕМ ЭТОТ СКРИПТ СУЩЕСТВУЕТ:
зазоры вокруг бытовой техники жили в ДВУХ местах — в ядре
(core/models/appliance_gaps.py) и отдельной копией на фронте
(web/src/applianceRules.ts). Два списка чисел, которые человек
должен был держать одинаковыми руками. Они разошлись: в ядре у
прибора есть поле `front` (выступ фасада вперёд), а на фронте его
не было вовсе — сцена рисовала холодильник и плиту заподлицо с
мебелью, хотя ядро считало иначе. Отсюда «техника смещается» и
«столешница не сходится над плитой».

Правило №3 проекта: ядро — единственный источник истины по
геометрии, фронт только рисует. Здесь это правило становится
механическим: числа берутся из Python и записываются в
web/src/applianceRules.generated.ts. Файл править руками нельзя —
он перезаписывается.

Запуск:
    python tools/gen_appliance_rules.py           # записать
    python tools/gen_appliance_rules.py --check   # только сверить

--check ничего не пишет и возвращает 1 при расхождении: так
рассинхрон ловится в selfcheck и в тестах, а не у мастера в цеху.
"""

import sys
from pathlib import Path

# Консоль Windows по умолчанию не в UTF-8
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core.models.appliance_gaps import (  # noqa: E402
    APPLIANCE_GAPS,
    COUNTER_SURFACE_Y,
    COUNTERTOP_OVER_STOVE,
    DEFAULT_GAP,
    MIN_MEZZANINE_H,
    T,
    WALL_CLEARANCE,
)

TARGET = ROOT / "web" / "src" / "applianceRules.generated.ts"

HEADER = """\
// ВНИМАНИЕ: файл создан автоматически, править руками нельзя.
// Источник — core/models/appliance_gaps.py (правило №3: ядро —
// единственный источник истины по геометрии, фронт только рисует).
// Перегенерация: python tools/gen_appliance_rules.py
// Сверка без записи: python tools/gen_appliance_rules.py --check

import type { ApplianceType } from "./types";

export interface Gap {
  side: number;   // с каждого бока до стойки/соседа
  top: number;    // сверху до полки антресоли (вентиляция)
  front: number;  // выступ фасада прибора от плоскости мебели
}
"""


def _gap_ts(gap) -> str:
    """Один зазор в виде TS-литерала."""
    return f"{{ side: {gap.side}, top: {gap.top}, front: {gap.front} }}"


def render() -> str:
    """Полный текст генерируемого файла."""
    lines = [HEADER]
    lines.append("")
    lines.append("export const T = %d;                     "
                 "// толщина ЛДСП, мм" % T)
    lines.append("export const WALL_CLEARANCE = %d;        "
                 "// зазор мебели до стены" % WALL_CLEARANCE)
    lines.append("export const COUNTERTOP_OVER_STOVE = %d; "
                 "// нахлёст столешницы на плиту"
                 % COUNTERTOP_OVER_STOVE)
    lines.append("export const MIN_MEZZANINE_H = %d;      "
                 "// минимум на антресоль" % MIN_MEZZANINE_H)
    lines.append("export const COUNTER_SURFACE_Y = %d;    "
                 "// верх рабочей поверхности от пола"
                 % COUNTER_SURFACE_Y)
    lines.append("")
    lines.append("export const APPLIANCE_GAPS: "
                 "Record<ApplianceType, Gap> = {")
    for name, gap in APPLIANCE_GAPS.items():
        lines.append(f"  {name}: {_gap_ts(gap)},")
    lines.append("};")
    lines.append("")
    lines.append(f"export const DEFAULT_GAP: Gap = {_gap_ts(DEFAULT_GAP)};")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    want = render()
    check = "--check" in sys.argv

    if check:
        if not TARGET.exists():
            print(f"НЕТ ФАЙЛА: {TARGET.relative_to(ROOT)}")
            print("Запусти: python tools/gen_appliance_rules.py")
            return 1
        have = TARGET.read_text(encoding="utf-8")
        if have != want:
            print("РАССИНХРОН: правила техники на фронте разошлись с ядром.")
            print(f"Файл: {TARGET.relative_to(ROOT)}")
            print("Почини: python tools/gen_appliance_rules.py")
            return 1
        print("Правила техники: фронт совпадает с ядром.")
        return 0

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(want, encoding="utf-8")
    print(f"Записано: {TARGET.relative_to(ROOT)}")
    print(f"Приборов: {len(APPLIANCE_GAPS)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
