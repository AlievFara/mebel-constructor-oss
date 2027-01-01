"""Наполнить площадку демонстрационными исполнителями.

ЗАЧЕМ. Пустая витрина выглядит как мёртвая площадка: первый настоящий
мастер, зайдя на главную, увидит три пустых слайда и уйдёт. Три мастера
и три производства с работами показывают, КАК будет выглядеть его
карточка, когда он загрузит свои фото.

⚠️ ЭТО ДЕМОНСТРАЦИЯ, И ОНА ПОМЕЧЕНА.
  · У всех демо-пользователей `tg_id` из служебного диапазона
    (DEMO_TG_BASE) — по нему их всегда можно отличить и удалить.
  · Имена вымышленные, картинки НАРИСОВАННЫЕ, а не чужие фото:
    подписать снимок чужой кухни именем мастера значит обмануть
    клиента, который по нему закажет.
  · Рейтинги и число заказов — правдоподобные, но выдуманные. Перед
    запуском настоящей рекламы демо надо снести:

        python tools/seed_demo.py --clear

Запуск на сервере (внутри контейнера, где есть база):

        docker exec mebel_site python tools/seed_demo.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.storage import PORTFOLIO_DIR, _ensure_dirs   # noqa: E402
from db.models import PerformerProfile, Role, User     # noqa: E402
from db.base import SessionLocal                       # noqa: E402

# Служебный диапазон id: настоящий Telegram таких не выдаёт, значит
# спутать демо с живым человеком невозможно
DEMO_TG_BASE = 900_000_001


# ---------------------------------------------------------------
# Рисунки работ (SVG). Не фотографии — см. предупреждение выше
# ---------------------------------------------------------------

def _room(wall: str, floor: str) -> str:
    return (
        f'<rect width="640" height="420" fill="{wall}"/>'
        f'<rect y="330" width="640" height="90" fill="{floor}"/>'
        '<rect y="326" width="640" height="5" fill="rgba(0,0,0,.10)"/>'
    )


def _door(x: int, y: int, w: int, h: int, c: str, handle: bool = True) -> str:
    out = (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{c}"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="none"'
        ' stroke="rgba(0,0,0,.13)"/>'
    )
    if handle:
        out += (
            f'<rect x="{x + w - 14}" y="{y + h // 2 - 12}" width="4"'
            ' height="24" rx="2" fill="rgba(15,23,42,.42)"/>'
        )
    return out


def _kitchen(low: str, top: str, counter: str) -> str:
    base = "".join(_door(60 + i * 118, 210, 110, 118, low) for i in range(4))
    wall = "".join(_door(60 + i * 118, 70, 110, 92, top) for i in range(3))
    return (
        _room("#e8edf3", "#cbb79c") + wall
        + '<rect x="60" y="162" width="472" height="48"'
          ' fill="rgba(15,23,42,.06)"/>'
        + base
        + f'<rect x="52" y="198" width="488" height="16" rx="3"'
          f' fill="{counter}"/>'
        + '<rect x="404" y="70" width="128" height="258" rx="5"'
          ' fill="#b9c2cc"/>'
    )


def _wardrobe(body: str, mirror: str) -> str:
    return (
        _room("#eef1f6", "#c9b294")
        + f'<rect x="88" y="52" width="464" height="278" rx="6"'
          f' fill="{body}"/>'
        + _door(96, 60, 146, 262, body, False)
        + f'<rect x="250" y="60" width="146" height="262" rx="4"'
          f' fill="{mirror}"/>'
        + '<path d="M250 322 L396 60" stroke="rgba(255,255,255,.45)"'
          ' stroke-width="18" fill="none"/>'
        + _door(404, 60, 140, 262, body, False)
        + '<rect x="242" y="60" width="8" height="262"'
          ' fill="rgba(15,23,42,.28)"/>'
        + '<rect x="396" y="60" width="8" height="262"'
          ' fill="rgba(15,23,42,.28)"/>'
    )


def _shelf(wood: str) -> str:
    rows = "".join(
        f'<rect x="110" y="{y}" width="420" height="12" rx="3"'
        f' fill="{wood}"/>'
        for y in (90, 152, 214, 276)
    )
    books = "".join(
        f'<rect x="{130 + i * 26}" y="104" width="16" height="48" rx="2"'
        f' fill="rgba(37,99,235,{0.25 + (i % 3) * 0.2:.2f})"/>'
        for i in range(6)
    )
    return (
        _room("#edf0f5", "#c7ae8e")
        + f'<rect x="110" y="78" width="14" height="252" fill="{wood}"/>'
        + f'<rect x="516" y="78" width="14" height="252" fill="{wood}"/>'
        + f'<rect x="313" y="78" width="10" height="252" fill="{wood}"/>'
        + rows + books
    )


def _dressing(wood: str) -> str:
    hangers = "".join(
        f'<rect x="{150 + i * 34}" y="150" width="24" height="120" rx="6"'
        f' fill="rgba(15,23,42,{0.18 + (i % 2) * 0.12:.2f})"/>'
        for i in range(7)
    )
    return (
        _room("#e9eef4", "#c4ad8f")
        + f'<rect x="110" y="60" width="420" height="270" rx="6"'
          f' fill="{wood}"/>'
        + '<rect x="126" y="76" width="388" height="238" rx="4"'
          ' fill="#f4f1ec"/>'
        + '<rect x="140" y="140" width="360" height="8" rx="4"'
          ' fill="#8d99a8"/>'
        + hangers
        + f'<rect x="140" y="286" width="170" height="14" rx="3"'
          f' fill="{wood}"/>'
        + f'<rect x="330" y="286" width="170" height="14" rx="3"'
          f' fill="{wood}"/>'
    )


def _workshop() -> str:
    return (
        _room("#e6e9ee", "#b8a184")
        + '<rect x="70" y="96" width="120" height="234" rx="4"'
          ' fill="#d7c3a4"/>'
        + '<rect x="96" y="96" width="120" height="234" rx="4"'
          ' fill="#c9b295"/>'
        + '<rect x="122" y="96" width="120" height="234" rx="4"'
          ' fill="#bda587"/>'
        + '<rect x="300" y="218" width="270" height="16" rx="3"'
          ' fill="#a9743f"/>'
        + '<rect x="316" y="234" width="16" height="96" fill="#8a5c31"/>'
        + '<rect x="538" y="234" width="16" height="96" fill="#8a5c31"/>'
        + '<rect x="352" y="188" width="86" height="30" rx="4"'
          ' fill="#4b5563"/>'
        + '<circle cx="482" cy="200" r="19" fill="none" stroke="#6b7280"'
          ' stroke-width="6"/>'
    )


SCENES: dict[str, str] = {
    "kitchen_warm": _kitchen("#e5d3bb", "#f2e9dc", "#6b7280"),
    "kitchen_gray": _kitchen("#8f9aa8", "#dfe4ea", "#3f4854"),
    "kitchen_green": _kitchen("#7f9c86", "#e6ece7", "#4b5563"),
    "wardrobe_oak": _wardrobe("#c8ab86", "#dfe7ee"),
    "wardrobe_wenge": _wardrobe("#6a544a", "#d9e2ea"),
    "shelf_oak": _shelf("#c9a97f"),
    "shelf_white": _shelf("#e7e3dc"),
    "dressing": _dressing("#d8c4a5"),
    "workshop": _workshop(),
}


def write_shots(user_id: int, names: list[str]) -> list[str]:
    """Разложить рисунки по папке пользователя и вернуть их URL.

    Файлы кладутся туда же, куда попадут настоящие фото мастера, и
    отдаются той же статикой: заменить их живыми работами можно будет,
    ничего не меняя в коде.
    """
    _ensure_dirs()
    folder = PORTFOLIO_DIR / str(user_id)
    folder.mkdir(parents=True, exist_ok=True)
    urls: list[str] = []
    for name in names:
        body = SCENES[name]
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"'
            f' viewBox="0 0 640 420">{body}</svg>'
        )
        (folder / f"{name}.svg").write_text(svg, encoding="utf-8")
        urls.append(f"/static/portfolio/{user_id}/{name}.svg")
    return urls


# ---------------------------------------------------------------
# Сами исполнители
# ---------------------------------------------------------------
# Рейтинги разные и НЕ круглые: семь одинаковых пятёрок на витрине
# читаются как накрутка, а не как рейтинг.

# Explicitly synthetic fixtures; no real names, businesses, reviews or order records.
DEMO: list[dict] = [
    {
        "role": role,
        "name": f"DEMO FIXTURE {i + 1}",
        "shop": f"DEMO FIXTURE {i + 1}",
        "spec": "Synthetic furniture sample",
        "city": "tashkent",
        "region": "tashkent_city",
        "rating": 0.0,
        "orders": 0,
        "top": False,
        "about": "Fictional development-only example; not an actual provider.",
        "shots": shots,
    }
    for i, (role, shots) in enumerate([
        (Role.master, ["kitchen_warm", "dressing"]),
        (Role.master, ["wardrobe_wenge", "wardrobe_oak"]),
        (Role.master, ["shelf_oak", "shelf_white"]),
        (Role.factory, ["kitchen_green", "workshop"]),
        (Role.factory, ["wardrobe_oak", "shelf_oak"]),
        (Role.factory, ["shelf_white", "kitchen_gray"]),
    ])
]



def clear(session) -> int:
    """Убрать демонстрационных исполнителей и их картинки."""
    import shutil

    users = session.query(User).filter(
        User.tg_id >= DEMO_TG_BASE,
        User.tg_id < DEMO_TG_BASE + 1000,
    ).all()
    for user in users:
        folder = PORTFOLIO_DIR / str(user.id)
        if folder.is_dir():
            shutil.rmtree(folder, ignore_errors=True)
        session.delete(user)      # профиль уедет каскадом
    session.commit()
    return len(users)


def seed(session) -> int:
    """Завести демонстрационных исполнителей (повторный запуск безопасен)."""
    made = 0
    for i, row in enumerate(DEMO):
        tg_id = DEMO_TG_BASE + i
        user = session.query(User).filter(User.tg_id == tg_id).one_or_none()
        if user is None:
            user = User(tg_id=tg_id, role=row["role"])
            session.add(user)
        user.full_name = row["name"]
        user.role = row["role"]
        user.region = row["region"]
        user.city = row["city"]
        user.is_active = True
        session.commit()
        session.refresh(user)

        profile = session.query(PerformerProfile).filter(
            PerformerProfile.user_id == user.id).one_or_none()
        if profile is None:
            profile = PerformerProfile(user_id=user.id)
            session.add(profile)

        profile.shop_name = row["shop"]
        profile.about = row["about"]
        profile.specialization = row["spec"]
        profile.rating = row["rating"]
        profile.orders_done = row["orders"]
        profile.is_top = row["top"]
        # Одобрен: демо для того и заводится, чтобы попасть на витрину
        profile.is_approved = True
        profile.accepts_orders = False
        profile.region = row["region"]
        profile.city = row["city"]
        profile.portfolio = write_shots(user.id, row["shots"])
        session.commit()
        made += 1
    return made


def main() -> None:
    session = SessionLocal()
    try:
        if "--clear" in sys.argv:
            n = clear(session)
            print(f"Удалено демонстрационных исполнителей: {n}")
            return
        n = seed(session)
        print(f"Готово: {n} демонстрационных исполнителей на витрине.")
        print("Снести их потом: python tools/seed_demo.py --clear")
    finally:
        session.close()


if __name__ == "__main__":
    main()
