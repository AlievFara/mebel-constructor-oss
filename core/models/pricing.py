"""Цены маркетплейса: профиль каждого мастера + что видит клиент.

МОДЕЛЬ ПЛОЩАДКИ (важно для всей логики ниже):
- клиент сам рисует мебель в конструкторе;
- заказ берёт мастер, и у КАЖДОГО мастера свои расценки и наценка;
- клиент НЕ должен видеть себестоимость: «листы по 450 000 + работа»
  вызывает торг и обесценивает работу мастера. Он видит только
  итоговую цену (или вилку «от и до» по мастерам площадки);
- полную смету видит сам мастер в личном кабинете и получает
  клиент вместе с купленной документацией.

Отсюда два разных расчёта:
- `public_price()` — для витрины: только итог, без разбивки;
- `full_estimate()` — для мастера: материалы, фурнитура, работы,
  наценка, прибыль.
"""

from pydantic import BaseModel, Field

from core.storage import read_catalog, write_section


class WorkRates(BaseModel):
    """Расценки одного мастера. Ноль = работа не считается."""

    # Распил: цена за погонный метр реза
    cut_per_m: int = Field(default=8_000, ge=0)
    # Кромление: 0.4мм и 2мм — разные ленты и режимы станка
    edge04_per_m: int = Field(default=6_000, ge=0)
    edge2_per_m: int = Field(default=12_000, ge=0)
    # Присадка: отверстия под конфирматы, петли, направляющие
    drill_per_hole: int = Field(default=900, ge=0)
    # Сборка: доля от стоимости материалов с фурнитурой
    assembly_pct: int = Field(default=15, ge=0, le=60)
    # Доставка и монтаж у клиента
    delivery: int = Field(default=250_000, ge=0)
    # Наценка мастера на всю себестоимость — его прибыль
    margin_pct: int = Field(default=25, ge=0, le=200)
    # Наценка на материалы: мастер закупает не по каталожной цене
    # (своя логистика, свои скидки поставщика)
    material_markup_pct: int = Field(default=0, ge=-30, le=100)


class PriceProfile(BaseModel):
    """Профиль мастера на площадке."""

    id: str
    master_name: str
    # Неактивный профиль не участвует в вилке цен на витрине
    active: bool = True
    city: str = ""
    rates: WorkRates = Field(default_factory=WorkRates)


RATE_SPECS = [
    ("cut_per_m", "Распил, за пог.м реза",
     "Длина реза считается по периметру деталей", "сум/пог.м"),
    ("edge04_per_m", "Кромка 0.4мм, за пог.м",
     "Тонкая кромка на внутренние торцы", "сум/пог.м"),
    ("edge2_per_m", "Кромка 2мм, за пог.м",
     "Толстая кромка на фасады и лицевые торцы", "сум/пог.м"),
    ("drill_per_hole", "Присадка, за отверстие",
     "Конфирматы, петли, полкодержатели, направляющие", "сум/шт"),
    ("assembly_pct", "Сборка, % от материалов",
     "Работа сборщика: корпус, фасады, фурнитура", "%"),
    ("delivery", "Доставка и монтаж",
     "Фиксированная сумма на изделие", "сум"),
    ("margin_pct", "Ваша наценка, %",
     "Прибыль поверх себестоимости и работ", "%"),
    ("material_markup_pct", "Наценка на материалы, %",
     "Если закупаете дороже или дешевле каталога площадки", "%"),
]

# Профиль площадки по умолчанию: по нему считается витрина, пока
# на заказ не откликнулся ни один мастер
DEFAULT_PROFILE_ID = "default"

PROFILES: dict[str, PriceProfile] = {}


def _builtin_profile() -> PriceProfile:
    return PriceProfile(
        id=DEFAULT_PROFILE_ID, master_name="Средняя цена площадки",
        rates=WorkRates())


def reload_profiles() -> None:
    """Перечитать профили мастеров из файла."""
    raw = read_catalog().get("price_profiles")
    PROFILES.clear()
    if raw:
        for item in raw:
            try:
                pr = PriceProfile(**item)
                PROFILES[pr.id] = pr
            except Exception:      # noqa: BLE001 — битую строку пропускаем
                continue
    if DEFAULT_PROFILE_ID not in PROFILES:
        PROFILES[DEFAULT_PROFILE_ID] = _builtin_profile()


def save_profiles() -> None:
    write_section("price_profiles",
                  [p.model_dump() for p in PROFILES.values()])


def save_profile(profile: PriceProfile) -> PriceProfile:
    PROFILES[profile.id] = profile
    save_profiles()
    return profile


def delete_profile(profile_id: str) -> bool:
    """Удалить профиль мастера. Профиль площадки удалить нельзя."""
    if profile_id == DEFAULT_PROFILE_ID or profile_id not in PROFILES:
        return False
    del PROFILES[profile_id]
    save_profiles()
    return True


def reset_profiles() -> None:
    PROFILES.clear()
    PROFILES[DEFAULT_PROFILE_ID] = _builtin_profile()
    save_profiles()


def get_profile(profile_id: str | None) -> PriceProfile:
    """Профиль по id. Неизвестный id — профиль площадки."""
    if profile_id and profile_id in PROFILES:
        return PROFILES[profile_id]
    return PROFILES.get(DEFAULT_PROFILE_ID) or _builtin_profile()


def active_profiles() -> list[PriceProfile]:
    """Мастера, участвующие в вилке цен на витрине."""
    return [p for p in PROFILES.values() if p.active]


class WorkLine(BaseModel):
    """Строка работ в смете мастера."""

    name: str
    quantity: int
    unit: str
    unit_price: int
    cost: int


def work_lines(product, materials_cost: int, fittings_cost: int,
               rates: WorkRates | None = None) -> list[WorkLine]:
    """Работы по изделию: распил, кромка, присадка, сборка, доставка.

    Считается из ТОЙ ЖЕ деталировки, что уходит в цех, — поэтому
    цифры сходятся с тем, что реально будут пилить и кромить.
    """
    r = rates or WorkRates()
    lines: list[WorkLine] = []

    cut_m = sum(
        (pl.length + pl.width) * pl.quantity for pl in product.panels
    ) / 1000
    if r.cut_per_m and cut_m:
        lines.append(WorkLine(
            name="Распил (пог.м реза)", quantity=round(cut_m),
            unit="пог.м", unit_price=r.cut_per_m,
            cost=round(cut_m) * r.cut_per_m))

    # Кромка: по РЕАЛЬНЫМ сторонам, которые кромятся
    edge04 = 0.0
    edge2 = 0.0
    for pl in product.panels:
        e = pl.edges
        for side, length in (
            (e.length_1, pl.length), (e.length_2, pl.length),
            (e.width_1, pl.width), (e.width_2, pl.width),
        ):
            if side.value == "thin":
                edge04 += length * pl.quantity / 1000
            elif side.value == "thick":
                edge2 += length * pl.quantity / 1000
    if r.edge04_per_m and edge04:
        lines.append(WorkLine(
            name="Кромление 0.4мм", quantity=round(edge04), unit="пог.м",
            unit_price=r.edge04_per_m, cost=round(edge04) * r.edge04_per_m))
    if r.edge2_per_m and edge2:
        lines.append(WorkLine(
            name="Кромление 2мм", quantity=round(edge2), unit="пог.м",
            unit_price=r.edge2_per_m, cost=round(edge2) * r.edge2_per_m))

    # Присадка: отверстия под крепёж и фурнитуру
    holes = 0
    for f in product.fittings:
        n = f.name.lower()
        if "конфирмат" in n:
            holes += f.quantity * 2
        elif "петля" in n:
            holes += f.quantity * 4
        elif "полкодержатель" in n:
            holes += f.quantity
        elif "направляющие" in n:
            holes += f.quantity * 6
        elif "ручка" in n:
            holes += f.quantity * 2
    if r.drill_per_hole and holes:
        lines.append(WorkLine(
            name="Присадка (отверстий)", quantity=holes, unit="шт",
            unit_price=r.drill_per_hole, cost=holes * r.drill_per_hole))

    if r.assembly_pct:
        base = materials_cost + fittings_cost
        cost = base * r.assembly_pct // 100
        lines.append(WorkLine(
            name=f"Сборка ({r.assembly_pct}% от материалов)",
            quantity=1, unit="изд", unit_price=cost, cost=cost))

    if r.delivery:
        lines.append(WorkLine(
            name="Доставка и монтаж", quantity=1, unit="изд",
            unit_price=r.delivery, cost=r.delivery))
    return lines


class FullEstimate(BaseModel):
    """Полная смета — для мастера и для купленной документации."""

    profile_id: str
    master_name: str
    materials: int
    fittings: int
    works: list[WorkLine] = []
    works_total: int = 0
    cost: int = 0            # себестоимость мастера
    margin_pct: int = 0
    margin: int = 0
    total: int = 0           # цена для клиента


def full_estimate(product, materials_base: int, fittings_base: int,
                  profile: PriceProfile) -> FullEstimate:
    """Смета конкретного мастера по его расценкам."""
    r = profile.rates
    # Мастер закупает материалы по своей цене
    materials = materials_base + materials_base * r.material_markup_pct // 100
    works = work_lines(product, materials, fittings_base, r)
    works_total = sum(w.cost for w in works)
    cost = materials + fittings_base + works_total
    margin = cost * r.margin_pct // 100
    return FullEstimate(
        profile_id=profile.id, master_name=profile.master_name,
        materials=materials, fittings=fittings_base,
        works=works, works_total=works_total, cost=cost,
        margin_pct=r.margin_pct, margin=margin, total=cost + margin,
    )


class PublicPrice(BaseModel):
    """Что видит КЛИЕНТ на витрине: цена без разбора себестоимости.

    Разбивки нет сознательно: увидев «материалы 2 млн», клиент
    начинает торговаться и обесценивает работу мастера.
    """

    price: int              # ориентир площадки
    price_from: int         # самый дешёвый активный мастер
    price_to: int           # самый дорогой
    masters: int            # сколько мастеров готовы взяться
    currency: str = "сум"


def public_price(product, materials_base: int,
                 fittings_base: int) -> PublicPrice:
    """Цена для витрины: ориентир и вилка по мастерам площадки."""
    profiles = active_profiles() or [_builtin_profile()]
    totals = [
        full_estimate(product, materials_base, fittings_base, p).total
        for p in profiles
    ]
    base = full_estimate(product, materials_base, fittings_base,
                         get_profile(DEFAULT_PROFILE_ID)).total
    return PublicPrice(
        price=base, price_from=min(totals), price_to=max(totals),
        masters=len(profiles),
    )


reload_profiles()
