"""Каталог фурнитуры.

Как и MATERIALS — прообраз таблицы БД: после запуска админ-панели
цены и ассортимент фурнитуры управляются администратором, ядро
берёт цены только отсюда (никаких цен в коде деталировки).
"""

from pydantic import BaseModel

from core.storage import read_catalog, write_section


class FittingItem(BaseModel):
    """Единица каталога фурнитуры."""

    id: str
    name: str
    price_per_unit: int  # сум
    unit: str = "шт"


# Заводской прайс фурнитуры. Файл data/catalog.json главнее —
# цены поставщика меняются чаще, чем выходят релизы.
BUILTIN_FITTINGS: list[FittingItem] = [
        FittingItem(id="hinge", name="Петля накладная", price_per_unit=12_000),
        # Подъёмный механизм верхнего фасада (аналог Blum Aventos):
        # дверь уходит вверх, а не открывается вбок
        FittingItem(id="lift_mechanism", name="Подъёмный механизм",
                    price_per_unit=320_000),
        # Вставки в фасад-витрину (тренд 2026), цена за м²
        FittingItem(id="glass_insert", name="Стекло в фасад",
                    unit="м2", price_per_unit=180_000),
        FittingItem(id="mirror_insert", name="Зеркало в фасад",
                    unit="м2", price_per_unit=240_000),
        FittingItem(id="handle", name="Ручка", price_per_unit=25_000),
        FittingItem(id="rod", name="Штанга (хром)", price_per_unit=40_000),
        FittingItem(id="rod_holder", name="Штангодержатель", price_per_unit=5_000),
        FittingItem(id="confirmat", name="Конфирмат 7x50", price_per_unit=500),
        FittingItem(id="back_nail", name="Гвоздь/саморез задника", price_per_unit=100),
        FittingItem(id="foot", name="Подпятник", price_per_unit=2_000),
        FittingItem(id="slide", name="Направляющие ящика (пара)", price_per_unit=35_000),
        # Система купе: рельсы (верх+низ) погонажом и ролики на полотно
        FittingItem(id="sliding_track", name="Направляющая купе верх+низ (пог.м)",
                    unit="пог.м", price_per_unit=95_000),
        FittingItem(id="sliding_rollers", name="Ролики полотна купе (комплект)",
                    price_per_unit=120_000),
        # Откидной механизм вниз (секретер, барная секция): пара
        # ограничителей с доводчиком, фасад ложится горизонтально
        FittingItem(id="flap_stay", name="Откидной механизм вниз (пара)",
                    price_per_unit=90_000),
        # Полкодержатели: съёмные полки шкафа стоят на них, а не на
        # конфирматах — стандарт корпусной мебели (полку можно вынуть)
        FittingItem(id="shelf_holder", name="Полкодержатель", price_per_unit=800),
        # Анти-опрокидывание: высокая мебель крепится к стене.
        # Стандарт безопасности EN 14749 — шкаф не должен падать,
        # если ребёнок повиснет на открытой двери
        FittingItem(id="wall_anchor", name="Крепление к стене (анти-опрокидывание)",
                    price_per_unit=8_000),
        FittingItem(id="mirror", name="Зеркало", price_per_unit=180_000),
        FittingItem(id="wall_mount", name="Навес кухонный (пара)", price_per_unit=15_000),
        FittingItem(id="led_strip", name="LED-подсветка рабочей зоны (пог.м)", price_per_unit=90_000),
        # --- Классика: раскладка, погонаж, отделка фасада ---
        # Раскладка витража (переплёт): режется в пог.м и вклеивается
        # в стекло — листового раскроя тут нет
        FittingItem(id="glass_grid", name="Раскладка витража (пог.м)",
                    unit="пог.м", price_per_unit=45_000),
        # Решётка/ротанг вместо стекла — считается по площади вставки
        FittingItem(id="lattice_insert", name="Решётка (ротанг) в фасад",
                    unit="м2", price_per_unit=260_000),
        # Карниз и пилястры — ПОГОНАЖ, не листовой раскрой
        FittingItem(id="cornice_simple", name="Карниз гладкий (пог.м)",
                    unit="пог.м", price_per_unit=120_000),
        FittingItem(id="cornice_carved", name="Карниз резной (пог.м)",
                    unit="пог.м", price_per_unit=280_000),
        FittingItem(id="pilaster", name="Пилястра (пог.м)",
                    unit="пог.м", price_per_unit=210_000),
        # Отделка фасада: на раскрой не влияет, на цену — да
        FittingItem(id="finish_patina", name="Патина по фасаду",
                    unit="м2", price_per_unit=320_000),
        FittingItem(id="finish_gloss", name="Глянцевый лак по фасаду",
                    unit="м2", price_per_unit=190_000),
        # Фрезеровка реечного фасада: считается ПОГОНАЖОМ по рейкам
        FittingItem(id="milling_slat", name="Фрезеровка реек по фасаду",
                    unit="пог.м", price_per_unit=38_000),
        # Алюминиевый профиль вокруг стекла (витрина без рамки)
        FittingItem(id="alu_profile", name="Алюминиевый профиль витрины",
                    unit="пог.м", price_per_unit=140_000),
        # --- Карго: выкатной стоячий модуль (бутылочница, специи) ---
        # Механизм на всю высоту секции, полки-корзины идут отдельно
        FittingItem(id="cargo_slide", name="Механизм карго (направляющие)",
                    price_per_unit=380_000),
        FittingItem(id="cargo_basket", name="Корзина карго (ярус)",
                    price_per_unit=95_000),
        # --- Классический декор (штучно и погонажом) ---
        FittingItem(id="decor_rosette", name="Резная накладка (розетка)",
                    price_per_unit=180_000),
        FittingItem(id="decor_cartouche", name="Резной картуш на фасад",
                    price_per_unit=450_000),
        FittingItem(id="decor_carving", name="Резьба по фасаду (пог.м)",
                    unit="пог.м", price_per_unit=260_000),
        FittingItem(id="capital", name="Капитель пилястры (резная)",
                    price_per_unit=220_000),
        FittingItem(id="fluting", name="Каннелюры по пилястре (пог.м)",
                    unit="пог.м", price_per_unit=95_000),
        FittingItem(id="dentil", name="Зубчатый пояс карниза (пог.м)",
                    unit="пог.м", price_per_unit=140_000),
        FittingItem(id="portal_arch", name="Портал над вытяжкой (арка)",
                    price_per_unit=850_000),
        # --- Формы и стекло ---
        # Гнутый фасад: вакуумное прессование на шаблоне, цена за м²
        FittingItem(id="curved_facade", name="Гнутый радиусный фасад",
                    unit="м2", price_per_unit=1_400_000),
        FittingItem(id="glass_tint", name="Тонировка/матирование стекла",
                    unit="м2", price_per_unit=85_000),
        FittingItem(id="sliding_divider",
                    name="Профиль-разделитель полотна купе (пог.м)",
                    unit="пог.м", price_per_unit=70_000),
        FittingItem(id="sink_cutout", name="Врезка мойки (вырез в столешнице)", price_per_unit=100_000),
]

FITTINGS: dict[str, FittingItem] = {}


def _apply(items: list[FittingItem]) -> None:
    FITTINGS.clear()
    FITTINGS.update({f.id: f for f in items})


def reload_fittings() -> None:
    """Перечитать прайс из файла (или засеять заводским)."""
    raw = read_catalog().get("fittings")
    if raw is None:
        _apply(BUILTIN_FITTINGS)
        return
    _apply([FittingItem(**f) for f in raw])


def save_fittings() -> None:
    write_section("fittings", [f.model_dump() for f in FITTINGS.values()])


def sync_fittings() -> int:
    """Добрать заводские позиции прайса, которых нет в каталоге."""
    added = 0
    for f in BUILTIN_FITTINGS:
        if f.id not in FITTINGS:
            FITTINGS[f.id] = f
            added += 1
    if added:
        save_fittings()
    return added


def reset_fittings() -> None:
    _apply(BUILTIN_FITTINGS)
    save_fittings()


reload_fittings()


def get_fitting(fitting_id: str) -> FittingItem:
    """Фурнитура по id с понятной ошибкой.

    Если админ удалил позицию, которую использует ядро (петля,
    конфирмат), падать нельзя — берём заводскую, иначе расчёт
    встанет на ровном месте.
    """
    if fitting_id in FITTINGS:
        return FITTINGS[fitting_id]
    fallback = next(
        (f for f in BUILTIN_FITTINGS if f.id == fitting_id), None)
    if fallback is None:
        raise ValueError(f"Фурнитура '{fitting_id}' не найдена в каталоге")
    return fallback
