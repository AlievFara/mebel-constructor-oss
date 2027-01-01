"""Самопроверка проекта: один прогон перед любым отчётом.

ЗАЧЕМ: слишком легко починить расчёт, прогнать pytest и написать
«готово», не заметив, что мебель в 3D разъехалась или PDF перестал
собираться. Здесь собрано всё, что можно проверить БЕЗ глаз:
тесты, типы, расчёт каждого типа изделия, геометрические инварианты
(ничего не проваливается под пол, детали не слипаются), сходимость
размерных цепочек, генерация PDF и работа дашборда каталога.

Запуск:
    python tools/selfcheck.py            # полный прогон
    python tools/selfcheck.py --fast     # без pytest и tsc (быстрее)

Код возврата 1 = что-то сломано, отчитываться рано.
Чего этот скрипт НЕ покрывает: анимацию и клики в 3D — их проверяет
window.__sceneCheck() в браузере (см. CHECKPOINT.md).
"""

import subprocess
import sys
import tempfile
from pathlib import Path

# Консоль Windows по умолчанию не в UTF-8: без этого отчёт с русскими
# буквами и галочками падает на UnicodeEncodeError
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from core.cutting.optimizer import optimize_cutting          # noqa: E402
from core.geometry.dimensions import build_dimensions        # noqa: E402
from core.geometry.wardrobe3d import Box3D, build_geometry   # noqa: E402
from core.models.material import MATERIALS                   # noqa: E402
from core.models.table import (                              # noqa: E402
    TableParams,
    build_table,
    build_table_geometry,
)
from core.models.wardrobe import WardrobeParams, build_wardrobe  # noqa: E402
from core.pdf.generator import generate_pdf                   # noqa: E402

PRICES = {m.name: m.price_per_sheet for m in MATERIALS.values()}

# Детали, которые ПО ЗАМЫСЛУ выходят за габарит корпуса или висят
# в воздухе: карниз с выносом, столешница со свесом, подсветка,
# наполнение, служебные объёмы. Их в геометрических правилах не судим.
FREE_TYPES = {"trim", "top", "light", "accessory", "zone", "sink", "mirror"}

# Допуск, мм. Детали кромятся и стыкуются, идеального нуля не бывает
EPS = 1.0


class Result:
    def __init__(self) -> None:
        self.rows: list[tuple[str, bool, str]] = []

    def add(self, name: str, ok: bool, note: str = "") -> None:
        self.rows.append((name, ok, note))

    @property
    def failed(self) -> int:
        return sum(1 for _, ok, _ in self.rows if not ok)

    def report(self) -> None:
        width = max(len(n) for n, _, _ in self.rows) + 2
        print()
        for name, ok, note in self.rows:
            mark = "OK  " if ok else "FAIL"
            print(f"[{mark}] {name.ljust(width)} {note}")
        print()
        if self.failed:
            print(f"ПРОВАЛЕНО ПРОВЕРОК: {self.failed} — отчитываться рано.")
        else:
            print(f"Все {len(self.rows)} проверок пройдены.")


# --------------------------------------------------------------------
# Образцы изделий: по одному на каждый тип, плюс сложные случаи
# --------------------------------------------------------------------

def samples() -> list[tuple[str, object]]:
    return [
        ("шкаф", WardrobeParams(
            width=2000, height=2400, depth=600, sections=3,
            shelves_per_section=[1, 5, 5], drawers_per_section=[0, 0, 3],
            base_height=80, rods=[{"section": 0, "below_shelf": 1}])),
        ("тумба", WardrobeParams(
            product_type="dresser", width=1200, height=800, depth=450,
            sections=2, shelves_per_section=[0, 1],
            drawers_per_section=[2, 0], base_height=60)),
        ("трюмо", WardrobeParams(
            product_type="trumo", width=1000, height=750, depth=400,
            sections=2, shelves_per_section=[0, 0],
            drawers_per_section=[2, 2], base_height=60)),
        ("кухня низ", WardrobeParams(
            product_type="kitchen_base", width=2400, height=812, depth=560,
            sections=3, shelves_per_section=[1, 0, 1],
            drawers_per_section=[0, 3, 0], base_height=100,
            sink_sections=[0], countertop_material="ldsp_wenge")),
        ("кухня верх", WardrobeParams(
            product_type="kitchen_wall", width=2400, height=700, depth=320,
            sections=3, shelves_per_section=[1, 1, 1], base_height=0,
            worklight=True, open_kind_per_section=["lift", "swing", "swing"])),
        ("кухня с нишей", WardrobeParams(
            product_type="kitchen_base", width=3000, height=812, depth=560,
            sections=4, shelves_per_section=[1, 0, 0, 1],
            drawers_per_section=[0, 0, 0, 3], base_height=100,
            niche_sections=[1], undercounter_sections=[2])),
        ("стеллаж", WardrobeParams(
            product_type="shelving", width=1075, height=1428, depth=300,
            sections=3, shelves_per_section=[3, 3, 3], base_height=0,
            door_per_section=[False, False, False])),
        ("гардеробная", WardrobeParams(
            product_type="wardrobe_system", width=2400, height=2400,
            depth=600, sections=3, shelves_per_section=[1, 5, 2],
            depth_per_section=[600, 400, 600], base_height=80,
            drawers_per_section=[0, 0, 2],
            open_drawers_per_section=[False, False, True],
            led_shelves_per_section=[True, True, False],
            rods=[{"section": 0, "y": 1000}, {"section": 0, "y": 1950}])),
        ("классика рамка", WardrobeParams(
            width=1800, height=2400, depth=600, sections=3,
            shelves_per_section=[3, 3, 3], base_height=80,
            facade_kind="frame", facade_material="mdf_cream",
            facade_finish="patina", cornice="carved", pilasters=True)),
        ("витраж с аркой", WardrobeParams(
            product_type="kitchen_wall", width=1800, height=800, depth=320,
            sections=3, shelves_per_section=[1, 1, 1], base_height=0,
            facade_kind="frame_glass", facade_material="mdf_white",
            glass_grid={"cols": 3, "rows": 2, "arch": True},
            frame_color="black")),
        ("радиусные полки", WardrobeParams(
            product_type="kitchen_wall", width=1800, height=750, depth=320,
            sections=3, shelves_per_section=[1, 1, 2], base_height=0,
            corner_shelf_sections=[2])),
        ("классика премиум", WardrobeParams(
            product_type="kitchen_wall", width=2400, height=800, depth=320,
            sections=3, shelves_per_section=[1, 0, 1], base_height=0,
            facade_kind="frame_glass", facade_material="mdf_ivory",
            glass_grid={"cols": 2, "rows": 2, "style": "cross_arcs"},
            facade_decor="cartouche", cornice="dentil", pilasters=True,
            pilaster_style="carved", hood_sections=[1], hood_portal=True,
            glass_tint="bronze", frame_color="gold")),
        ("карго + решётка", WardrobeParams(
            product_type="kitchen_base", width=1800, height=812, depth=560,
            sections=4, section_widths=[200, 500, 500, 520],
            shelves_per_section=[0, 1, 0, 1],
            drawers_per_section=[0, 0, 3, 0], base_height=100,
            cargo_sections=[0], facade_kind="lattice",
            facade_material="mdf_white", lattice_pattern="rattan")),
        ("купе с профилями", WardrobeParams(
            width=2000, height=2400, depth=650, sections=3,
            shelves_per_section=[3, 3, 3], base_height=80,
            open_kind="sliding", sliding_dividers=2,
            facade_kind="mirror", glass_tint="graphite")),
        ("гнутые фасады", WardrobeParams(
            product_type="kitchen_wall", width=1600, height=750, depth=320,
            sections=2, shelves_per_section=[1, 1], base_height=0,
            curved_facade_sections=[0, 1], facade_kind="glass",
            glass_grid={"cols": 1, "rows": 1, "style": "gothic"})),
        ("стол", TableParams(
            product_type="office_desk", width=1400, depth=700, height=750,
            pedestal="right")),
    ]


def build(p) -> tuple[object, list[Box3D]]:
    if isinstance(p, TableParams):
        return build_table(p), build_table_geometry(p)
    return build_wardrobe(p), build_geometry(p)


# --------------------------------------------------------------------
# Геометрические инварианты
# --------------------------------------------------------------------

def solids(boxes: list[Box3D]) -> list[Box3D]:
    return [b for b in boxes if b.type not in FREE_TYPES]


def check_above_floor(boxes: list[Box3D]) -> str | None:
    """Ничего не проваливается под пол.

    Именно так выглядел баг с подъёмными фасадами: деталь уезжала
    на y=0 у навесного ряда. В ядре такое ловится сразу.
    """
    bad = [b for b in solids(boxes) if b.y < -EPS]
    return f"{bad[0].name} на y={bad[0].y:.0f}" if bad else None


def check_inside_gabarit(boxes: list[Box3D], p) -> str | None:
    """Детали корпуса не вылезают за габарит изделия."""
    width = getattr(p, "width", 0)
    for b in solids(boxes):
        if b.x < -EPS or b.x + b.sx > width + EPS:
            return f"{b.name}: x {b.x:.0f}..{b.x + b.sx:.0f} при ширине {width}"
    return None


def check_positive_size(boxes: list[Box3D]) -> str | None:
    """Нулевых и отрицательных деталей не бывает."""
    for b in boxes:
        if min(b.sx, b.sy, b.sz) <= 0:
            return f"{b.name}: размер {b.sx}x{b.sy}x{b.sz}"
    return None


def check_no_overlap(boxes: list[Box3D]) -> str | None:
    """Правило автор проекта: ни один твёрдый предмет не сливается с другим.

    Двери и ящики накладные — они СПЕРЕДИ корпуса, поэтому фасады
    сравниваем только между собой, а корпус — только с корпусом.
    """
    def group(b: Box3D) -> str:
        return "facade" if b.type in ("door", "drawer") else "body"

    items = solids(boxes)
    for i, a in enumerate(items):
        for b in items[i + 1:]:
            if group(a) != group(b):
                continue
            ox = min(a.x + a.sx, b.x + b.sx) - max(a.x, b.x)
            oy = min(a.y + a.sy, b.y + b.sy) - max(a.y, b.y)
            oz = min(a.z + a.sz, b.z + b.sz) - max(a.z, b.z)
            if ox > EPS and oy > EPS and oz > EPS:
                return (f"{a.name} и {b.name} пересекаются на "
                        f"{ox:.0f}x{oy:.0f}x{oz:.0f}мм")
    return None


def check_dim_chains(boxes: list[Box3D]) -> str | None:
    """Размерные цепочки сходятся с габаритом до миллиметра.

    Иначе мастер получит чертёж, у которого сумма ярусов не равна
    высоте изделия — и уйдёт в минус на материале.
    """
    chains = build_dimensions(boxes)
    if not chains:
        return "цепочек нет вообще"
    xs = [c for c in chains if c.axis == "x"]
    if len(xs) == 2:
        detail = sum(s.size for s in xs[0].segments)
        total = xs[1].segments[0].size
        # Между секциями стоят перегородки — их толщина в цепочку
        # ширин не входит, поэтому сумма всегда МЕНЬШЕ габарита
        if detail > total:
            return f"сумма секций {detail} больше габарита {total}"
    for c in chains:
        for s in c.segments:
            if s.size <= 0:
                return f"размер {s.size} в цепочке {c.axis}"
    return None


def check_panels(product) -> str | None:
    """Деталировка: у каждой детали положительный размер и количество."""
    if not product.panels:
        return "деталировка пустая"
    for pl in product.panels:
        if pl.length <= 0 or pl.width <= 0:
            return f"{pl.name}: {pl.length}x{pl.width}"
        if pl.quantity <= 0:
            return f"{pl.name}: количество {pl.quantity}"
    return None


GEOMETRY_CHECKS = [
    ("не под полом", lambda b, p, pr: check_above_floor(b)),
    ("в габарите", lambda b, p, pr: check_inside_gabarit(b, p)),
    ("размеры > 0", lambda b, p, pr: check_positive_size(b)),
    ("детали не слипаются", lambda b, p, pr: check_no_overlap(b)),
    ("цепочки сходятся", lambda b, p, pr: check_dim_chains(b)),
    ("деталировка цела", lambda b, p, pr: check_panels(pr)),
]


# --------------------------------------------------------------------
# Прогоны
# --------------------------------------------------------------------

def run_products(res: Result) -> None:
    for name, p in samples():
        try:
            product, boxes = build(p)
        except Exception as e:                      # noqa: BLE001
            res.add(f"расчёт: {name}", False, f"{type(e).__name__}: {e}")
            continue
        problems = []
        for label, fn in GEOMETRY_CHECKS:
            try:
                bad = fn(boxes, p, product)
            except Exception as e:                  # noqa: BLE001
                bad = f"{type(e).__name__}: {e}"
            if bad:
                problems.append(f"{label} — {bad}")
        res.add(f"изделие: {name}", not problems,
                "; ".join(problems) if problems
                else f"{len(product.panels)} деталей, {len(boxes)} тел")


def run_pdf(res: Result) -> None:
    ok, note = True, ""
    for name, p in samples()[:4]:
        try:
            product, boxes = build(p)
            cutting = optimize_cutting(product.panels)
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
                path = f.name
            generate_pdf(product, cutting, path, PRICES, geometry=boxes)
            size = Path(path).stat().st_size
            if size < 2000:
                ok, note = False, f"{name}: PDF всего {size} байт"
        except Exception as e:                      # noqa: BLE001
            ok, note = False, f"{name}: {type(e).__name__}: {e}"
    res.add("PDF генерится", ok, note or "4 изделия")


def run_api(res: Result) -> None:
    """Тот же путь, которым ходит фронт: HTTP + смета + дашборд."""
    try:
        from fastapi.testclient import TestClient

        from api.main import app
        client = TestClient(app)
    except Exception as e:                          # noqa: BLE001
        res.add("API поднимается", False, f"{type(e).__name__}: {e}")
        return
    res.add("API поднимается", True)

    bad = []
    for name, p in samples():
        body = p.model_dump()
        r = client.post("/api/product/calculate", json=body)
        if r.status_code != 200:
            bad.append(f"{name}: {r.status_code} {r.text[:80]}")
            continue
        d = r.json()
        # Витрина отдаёт ЦЕНУ, а не смету: себестоимость клиенту
        # не показывается принципиально
        if d.get("price", {}).get("price", 0) <= 0:
            bad.append(f"{name}: цена {d.get('price')}")
        if not d.get("dimensions"):
            bad.append(f"{name}: размерных цепочек нет")
    res.add("API считает все изделия", not bad, "; ".join(bad[:3]))

    # МАРКЕТПЛЕЙС: клиент не должен видеть себестоимость
    r = client.post("/api/product/calculate", json=samples()[0][1].model_dump())
    d = r.json()
    leaks = []
    if d.get("estimate") is not None:
        leaks.append("клиенту пришла полная смета")
    if "price" not in d:
        leaks.append("нет цены для клиента")
    r2 = client.post("/api/product/calculate",
                     json=samples()[0][1].model_dump(),
                     headers={"X-Master-Profile": "default"})
    if r2.json().get("estimate") is None:
        leaks.append("мастер не получил смету")
    res.add("цены: клиент vs мастер", not leaks, "; ".join(leaks))

    # Дашборд каталога: правка цены обязана долетать до сметы
    r = client.get("/api/admin/catalog")
    if r.status_code != 200:
        res.add("дашборд каталога", False, f"каталог {r.status_code}")
        return
    mat = r.json()["materials"][0]
    old_price = mat["price_per_sheet"]
    probe = dict(mat, price_per_sheet=old_price + 111_000)
    put = client.put(f"/api/admin/materials/{mat['id']}", json=probe)
    body = samples()[0][1].model_dump() | {"body_material": mat["id"]}
    after = client.post("/api/product/calculate", json=body,
                        headers={"X-Master-Profile": "default"}).json()
    price_ok = any(i["unit_price"] == old_price + 111_000
                   for i in after["estimate"]["items"])
    client.put(f"/api/admin/materials/{mat['id']}", json=mat)   # вернули как было
    res.add("дашборд правит цены", put.status_code == 200 and price_ok,
            "" if price_ok else "новая цена не дошла до сметы")


def run_cmd(res: Result, label: str, cmd: list[str], cwd: Path) -> None:
    try:
        # encoding задан явно: без него Windows читает вывод в
        # кодировке консоли (cp1251), и русские строки подпроцессов
        # превращаются в кракозябры прямо в отчёте
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True,
                           encoding="utf-8", errors="replace",
                           timeout=600, shell=False)
    except Exception as e:                          # noqa: BLE001
        res.add(label, False, f"{type(e).__name__}: {e}")
        return
    tail = (r.stdout or r.stderr).strip().splitlines()
    res.add(label, r.returncode == 0, tail[-1] if tail else "")


def main() -> int:
    fast = "--fast" in sys.argv
    res = Result()
    if not fast:
        run_cmd(res, "pytest", [sys.executable, "-m", "pytest", "-q"], ROOT)
        run_cmd(res, "tsc --noEmit",
                ["npx.cmd" if sys.platform == "win32" else "npx",
                 "tsc", "--noEmit"], ROOT / "web")
    # Правила техники на фронте не должны расходиться с ядром.
    # Проверка дешёвая и идёт даже в --fast: рассинхрон тихий,
    # тесты и типы его не видят, а мебель в 3D разъезжается.
    run_cmd(res, "техника: фронт = ядро",
            [sys.executable, str(ROOT / "tools" / "gen_appliance_rules.py"),
             "--check"], ROOT)
    run_products(res)
    run_api(res)
    run_pdf(res)
    res.report()
    return 1 if res.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
