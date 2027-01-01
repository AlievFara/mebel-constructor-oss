"""API конструктора мебели.

Один POST-эндпоинт /api/wardrobe/calculate возвращает всё сразу
(геометрия + деталировка + раскрой + смета) — фронт делает один
запрос на каждое изменение параметров.

PDF отдаётся отдельно, генерируется на лету.

Запуск: uvicorn api.main:app --reload --port 8000
"""

import base64
import os
import tempfile
from contextlib import asynccontextmanager
from typing import Annotated, Union

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from core.cutting.optimizer import CuttingResult, optimize_cutting
from core.geometry.dimensions import DimChain, build_dimensions
from core.geometry.wardrobe3d import Box3D, build_geometry
from core.models.accessories import (
    ACCESSORIES,
    Accessory,
    reset_accessories,
    save_accessories,
    sync_accessories,
)
from core.models.fittings import (
    FITTINGS,
    FittingItem,
    reset_fittings,
    save_fittings,
    sync_fittings,
)
from core.models.material import (
    MATERIALS,
    EdgeType,
    Material,
    reset_materials,
    save_materials,
    sync_materials,
)
from core.models.pricing import (
    PROFILES,
    RATE_SPECS,
    FullEstimate,
    PriceProfile,
    PublicPrice,
    active_profiles,
    delete_profile,
    full_estimate,
    get_profile,
    public_price,
    reset_profiles,
    save_profile,
)
from core.models.settings import (
    SPECS,
    ProductionSettings,
    SettingSpec,
    reset_settings,
    save_settings,
)
from core.i18n import normalize_lang, t, translate_name
from core.i18n.decor import translate_decor
from core.i18n.texts import product_name, translate_warning
from core.models.settings import SETTINGS as PROD_SETTINGS
from core.models.project import ProjectCard, SavedProject
from core import project_store
from core.storage import DATA_DIR, delete_texture, save_texture
from core.models.table import (
    TableParams,
    build_table,
    build_table_geometry,
    collect_table_warnings,
)
from core.models.wardrobe import WardrobeParams, build_wardrobe, collect_warnings
from core.pdf.generator import generate_pdf

# Любой тип изделия: корпусная мебель или столы/стулья.
# Pydantic сам выбирает модель по полю product_type.
ProductParams = Annotated[
    Union[WardrobeParams, TableParams],
    Field(discriminator="product_type"),
]


def _build_any(params: WardrobeParams | TableParams):
    """Продукт + геометрия для любого типа изделия."""
    if isinstance(params, TableParams):
        return build_table(params), build_table_geometry(params)
    return build_wardrobe(params), build_geometry(params)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Что делаем при старте и остановке сервера.

    ⚠️ ИМЕННО lifespan, А НЕ `@app.on_event("startup")`. В новых версиях
    FastAPI/Starlette старый способ не срабатывает молча: слушатель бота
    не запускался, а ошибки в логе не было. Поймали тем, что Telegram
    отвечал на `getUpdates` вместо ожидаемого 409 Conflict — значит
    никто не слушал.
    """
    try:
        from api.tgbot import start_listener

        start_listener()
    except Exception as e:      # noqa: BLE001 — бот не критичен для расчёта
        import logging

        logging.getLogger(__name__).warning(
            "слушатель бота не запущен: %s", e)
    yield


app = FastAPI(title="Mebel Constructor API", version="0.1.0",
              lifespan=lifespan)

# Роутер сайта: исполнители, реклама, вход через Telegram.
# Подключается ОТДЕЛЬНО и «мягко»: если слой базы почему-то не
# импортируется (нет драйвера, старое окружение), конструктор всё равно
# должен подняться и считать раскрой — он от базы не зависит
try:
    from api.admin import router as admin_router
    from api.chat import router as chat_router
    from api.profile import router as profile_router
    from api.site import router as site_router

    app.include_router(site_router)
    app.include_router(chat_router)
    app.include_router(profile_router)
    app.include_router(admin_router)
except Exception as _site_error:      # noqa: BLE001
    import logging

    logging.getLogger(__name__).warning(
        "Сайтовая часть не подключена (%s). Конструктор работает.",
        _site_error)

# CORS: в разработке разрешаем фронт Vite; в проде заменить на домен
# Домены фронта задаются переменной MEBEL_ORIGINS через запятую.
# Без неё работает только локальная разработка — на проде фронт
# с другого домена получил бы отказ CORS и белый экран
_origins = os.environ.get("MEBEL_ORIGINS")
ALLOWED_ORIGINS = (
    [o.strip() for o in _origins.split(",") if o.strip()] if _origins
    else ["http://localhost:5173", "http://127.0.0.1:5173"]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ⚠️ СЖАТИЕ ОТВЕТОВ — НЕ УКРАШЕНИЕ, А УСЛОВИЕ РАБОТЫ ВНЕ ДОМА.
#
# Фронт со сценой three.js весит 1,3 МБ. Дома, по гигабитной сети, это
# незаметно. Но сайт живёт в Tailscale, и когда прямое соединение между
# рабочим компьютером и домашним сервером не устанавливается, трафик
# идёт через ретранслятор в Хельсинки — то есть каждый байт летит через
# пол-Европы и обратно. Полтора мегабайта по такому маршруту грузятся
# секундами, а на слабом канале обрываются вовсе: клиент видит белый
# экран и уходит.
#
# gzip ужимает JavaScript примерно вчетверо. Это самая дешёвая правка
# из всех возможных: одна строка против переписывания сборки.
#
# `minimum_size` — чтобы не тратить процессор на короткие ответы вроде
# `{"status":"ok"}`: сжатие там дороже пересылки.
app.add_middleware(GZipMiddleware, minimum_size=800)

# Фото декоров от поставщика раздаются отсюда: texture_url вида
# /static/textures/ldsp_sonoma.jpg
DATA_DIR.mkdir(parents=True, exist_ok=True)
(DATA_DIR / "textures").mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(DATA_DIR)), name="static")


def material_prices() -> dict[str, int]:
    """Цены листов по НАЗВАНИЮ материала.

    Считается на каждый запрос: админ мог поменять прайс минуту назад,
    кэшировать в модуле нельзя — смета уедет.
    """
    return {m.name: m.price_per_sheet for m in MATERIALS.values()}


def master_profile_of(
    x_master_profile: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> str | None:
    """Профиль расценок мастера — только если человек ВПРАВЕ его видеть.

    ⚠️ ЗАКРЫТАЯ ДЫРА. Раньше хватало заголовка `X-Master-Profile`: любой
    клиент подставлял строку и получал полную смету с СЕБЕСТОИМОСТЬЮ.
    По бизнес-модели площадки этого показывать нельзя — разбор «листы по
    450 000 + работа» обесценивает труд мастера и провоцирует торг.

    Теперь профиль отдаётся, если:
      - вошёл пользователь с ролью мастера или производителя, ЛИБО
      - авторизации на сервере нет вообще (локальная разработка: база и
        вход могут быть не подняты, а конструктор должен работать).

    Клиент, даже подставив заголовок, получит `None` — то есть цену без
    разбора, как и задумано.
    """
    if not x_master_profile:
        return None

    from api.auth import read_token

    # Локальная разработка без входа: токена бота нет, база может лежать.
    # Конструктор обязан работать, иначе не проверить расчёт
    if not os.environ.get("MEBEL_TG_TOKEN"):
        return x_master_profile

    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    payload = read_token(authorization[7:].strip())
    if not payload:
        return None
    # Роль лежит в подписанном токене — подделать её нельзя
    if payload.get("role") not in ("master", "factory", "admin"):
        return None
    return x_master_profile


def request_lang(
    lang: str | None = None,
    accept_language: str | None = Header(default=None),
) -> str:
    """Язык ответа.

    Явный `?lang=` главнее заголовка браузера: клиент мог переключить
    язык на сайте, и мебель должна прийти на нём, а не на языке системы.
    """
    return normalize_lang(lang or accept_language)


# --- Доступ к дашборду ---
# Пока проекта нет в проде, токен не задан и админка открыта локально.
# Достаточно выставить MEBEL_ADMIN_TOKEN в окружении сервера — и все
# правки каталога начнут требовать заголовок X-Admin-Token.
def admin_guard(x_admin_token: str | None = Header(default=None)) -> None:
    expected = os.environ.get("MEBEL_ADMIN_TOKEN")
    if expected and x_admin_token != expected:
        raise HTTPException(status_code=401, detail="Нужен токен админа")


# --- Доступ к документации ---
# PDF с деталировкой и картами раскроя — ГЛАВНЫЙ платный актив площадки:
# бесплатно клиент получает 3D и примерную цену, за документацию платит.
# Пока платежей нет, гейт включается переменной окружения — так же, как
# админский токен. Не задана (локальная разработка, демо) — PDF открыт
# и ничего не ломается.
#
# Когда появятся платежи: сюда встанет проверка «за этот проект заплатили»
# (транзакция `pdf_purchase` из концепции) вместо общего токена.
def doc_guard(
    audience: str = "client",
    x_doc_access: str | None = Header(default=None),
    x_admin_token: str | None = Header(default=None),
    x_master_profile: str | None = Header(default=None),
) -> None:
    expected = os.environ.get("MEBEL_DOC_TOKEN")
    if not expected:
        return                      # гейт выключен — режим разработки
    if x_admin_token and x_admin_token == os.environ.get("MEBEL_ADMIN_TOKEN"):
        return                      # админ площадки смотрит что угодно
    if x_doc_access == expected:
        # Комплект мастера (карты раскроя) — только мастеру: это его
        # ноу-хау, клиент за него как раз и платит
        if audience == "master" and not x_master_profile:
            raise HTTPException(
                status_code=403,
                detail="Комплект мастера доступен только мастеру")
        return
    raise HTTPException(
        status_code=402,
        detail="Документация продаётся отдельно: 3D и цена — бесплатно, "
               "чертежи, деталировка и раскрой — после оплаты")


class HandleOption(BaseModel):
    """Вариант фурнитуры для каталога (в будущем — из БД админки)."""

    id: str
    name: str
    color_hex: str = "#c9ced4"


class CatalogResponse(BaseModel):
    """Каталог для конструктора: материалы, фурнитура.

    Когда появится админ-панель, этот эндпоинт будет читать из БД:
    материалы с фото листов (texture_url), цены, размеры, наценки.
    """

    materials: list[Material]
    fittings: list[FittingItem]
    # Наполнение секций: сушилка, карго, брючница, корзины...
    accessories: list[Accessory]
    handle_models: list[HandleOption]
    handle_finishes: list[HandleOption]


@app.get("/api/catalog", response_model=CatalogResponse)
def catalog(lang: str = Depends(request_lang)) -> CatalogResponse:
    """Каталог для конструктора на языке клиента.

    Декор клиент выбирает глазами И по названию — именно на этом экране
    он решает, какого цвета будет кухня. «ЛДСП 16мм Дуб сонома» китайцу
    не говорит ни о материале, ни о породе.

    Торговые имена декоров (Sonoma, Votan, Carrara) остаются латиницей:
    по ним мастер ищет лист у поставщика.
    """
    return CatalogResponse(
        materials=[
            m.model_copy(update={"name": translate_decor(m.name, lang)})
            for m in MATERIALS.values()
        ],
        fittings=[
            f.model_copy(update={"name": translate_name(f.name, lang)})
            for f in FITTINGS.values()
        ],
        accessories=[
            a.model_copy(update={"name": translate_name(a.name, lang)})
            for a in ACCESSORIES.values()
        ],
        handle_models=[
            HandleOption(id="skoba", name="Скоба"),
            HandleOption(id="railing", name="Рейлинг"),
            HandleOption(id="knob", name="Кнопка"),
            HandleOption(id="profile", name="Профиль-ручка (Gola)"),
            HandleOption(id="edge", name="Торцевая (врезная)"),
            HandleOption(id="shell", name="Ракушка"),
        ],
        handle_finishes=[
            HandleOption(id="chrome", name="Хром", color_hex="#c9ced4"),
            HandleOption(id="nickel", name="Матовый никель", color_hex="#b8bcc0"),
            HandleOption(id="black", name="Чёрный матовый", color_hex="#2b2e31"),
            HandleOption(id="brass", name="Латунь", color_hex="#c9a227"),
            HandleOption(id="bronze", name="Бронза антик", color_hex="#7a5c3e"),
            HandleOption(id="gold", name="Золото", color_hex="#d4af37"),
            HandleOption(id="white", name="Белый", color_hex="#f2f2f2"),
        ],
    )


class PanelOut(BaseModel):
    """Строка деталировки для фронта."""

    name: str
    material: str
    length: int
    width: int
    saw_length: float
    saw_width: float
    quantity: int
    edges: str


class FittingOut(BaseModel):
    name: str
    quantity: int
    unit: str


class SheetOut(BaseModel):
    material: str
    used_pct: float


class EstimateItem(BaseModel):
    """Строка сметы: листы материала или позиция фурнитуры."""

    name: str
    quantity: int
    unit: str           # "лист" | "шт"
    unit_price: int     # сум — цена из каталога (в будущем из админки)
    cost: int


class EstimateOut(BaseModel):
    """Смета мастера: себестоимость + работы + его наценка.

    ⚠️ НЕ отдаётся клиенту на витрине: разбивка себестоимости
    обесценивает работу мастера и провоцирует торг. Клиент видит
    PublicPrice, полную смету — мастер и покупатель документации.
    """

    items: list[EstimateItem]
    materials: int      # сум
    fittings: int
    works: list[EstimateItem] = []
    works_total: int = 0
    cost: int = 0
    margin_pct: int = 0
    margin: int = 0
    total: int = 0


class CalculateResponse(BaseModel):
    """Ответ витрины. Себестоимости тут НЕТ — только цена."""

    product_name: str
    warnings: list[str] = []  # советы по правилам мебелестроения
    geometry: list[Box3D]
    # Размерные цепочки чертежа: габариты + размеры секций и ярусов.
    # Считаются в ядре, чтобы 3D и PDF показывали ОДНО И ТО ЖЕ
    dimensions: list[DimChain] = []
    panels: list[PanelOut]
    fittings: list[FittingOut]
    sheets: list[SheetOut]
    sheets_by_material: dict[str, int]
    # Цена для клиента: ориентир площадки + вилка по мастерам
    price: PublicPrice
    # Полная смета — ТОЛЬКО когда запрос пришёл от мастера
    # (заголовок X-Master-Profile) или при покупке документации
    estimate: EstimateOut | None = None


def _edge_str(panel) -> str:
    label = {EdgeType.NONE: "—", EdgeType.THIN: "0.4", EdgeType.THICK: "2"}
    e = panel.edges
    return f"{label[e.length_1]}/{label[e.length_2]}/{label[e.width_1]}/{label[e.width_2]}"


def _base_costs(product, cutting: CuttingResult) -> tuple[int, int]:
    """Закупка по каталогу площадки: листы и фурнитура."""
    prices = material_prices()
    materials = sum(
        prices.get(name, 0) * count
        for name, count in cutting.sheets_by_material().items()
    )
    fittings = sum(f.quantity * f.price_per_unit for f in product.fittings)
    return materials, fittings


def _estimate(product, cutting: CuttingResult,
              profile_id: str | None = None,
              lang: str = "ru") -> EstimateOut:
    """Смета по ЦЕЛЫМ листам и штукам фурнитуры (не по квадратам!).

    Раскрой уже посчитал, сколько листов каждого материала реально
    нужно (включая ХДФ на задник) — цена каждого листа из каталога.
    """
    items: list[EstimateItem] = []
    prices = material_prices()
    materials = 0
    for name, count in cutting.sheets_by_material().items():
        price = prices.get(name, 0)
        cost = price * count
        materials += cost
        items.append(EstimateItem(
            # Цену ищем по РУССКОМУ названию (ключ каталога), а
            # показываем переведённое — иначе смета не найдёт прайс
            name=translate_decor(name, lang), quantity=count,
            unit=t("unit.sheet", lang), unit_price=price, cost=cost,
        ))
    fittings = 0
    for f in product.fittings:
        cost = f.quantity * f.price_per_unit
        fittings += cost
        items.append(EstimateItem(
            name=translate_name(f.name, lang), quantity=f.quantity,
            unit=f.unit, unit_price=f.price_per_unit, cost=cost,
        ))
    # Смета конкретного мастера: его расценки и его наценка
    fe = full_estimate(product, materials, fittings, get_profile(profile_id))
    works = [
        EstimateItem(name=translate_name(w.name, lang), quantity=w.quantity,
                     unit=w.unit, unit_price=w.unit_price, cost=w.cost)
        for w in fe.works
    ]
    return EstimateOut(
        items=items, materials=fe.materials, fittings=fe.fittings,
        works=works, works_total=fe.works_total, cost=fe.cost,
        margin_pct=fe.margin_pct, margin=fe.margin, total=fe.total,
    )


@app.post("/api/product/calculate", response_model=CalculateResponse)
def calculate(
    params: ProductParams,
    x_master_profile: str | None = Depends(master_profile_of),
    lang: str = Depends(request_lang),
) -> CalculateResponse:
    """Расчёт изделия для конструктора.

    Клиент получает ЦЕНУ и вилку по мастерам. Полная смета с
    себестоимостью приходит только мастеру — он присылает id своего
    профиля в заголовке X-Master-Profile.

    Названия деталей, фурнитуры и предупреждения переводятся на язык
    клиента. Считается всё по-русски: перевод — только на выходе,
    формулы ядра не зависят от языка.
    """
    try:
        product, geometry = _build_any(params)
        cutting = optimize_cutting(product.panels)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    panels = []
    for p in product.panels:
        saw_l, saw_w = p.saw_size()
        panels.append(PanelOut(
            name=translate_name(p.name, lang),
            material=translate_decor(p.material.name, lang),
            length=p.length, width=p.width,
            saw_length=saw_l, saw_width=saw_w,
            quantity=p.quantity, edges=_edge_str(p),
        ))

    warnings = (collect_warnings(params) if isinstance(params, WardrobeParams)
                else collect_table_warnings(params))
    return CalculateResponse(
        product_name=product_name(product.name, lang),
        warnings=[translate_warning(w, lang) for w in warnings],
        geometry=geometry,
        dimensions=build_dimensions(geometry),
        panels=panels,
        fittings=[
            FittingOut(name=translate_name(f.name, lang),
                       quantity=f.quantity, unit=f.unit)
            for f in product.fittings
        ],
        sheets=[
            SheetOut(material=s.material_name, used_pct=s.used_area_pct())
            for s in cutting.sheets
        ],
        sheets_by_material=cutting.sheets_by_material(),
        price=public_price(product, *_base_costs(product, cutting)),
        estimate=(_estimate(product, cutting, x_master_profile, lang)
                  if x_master_profile else None),
    )


@app.post("/api/product/pdf")
def product_pdf(
    params: ProductParams,
    profile: str | None = None,
    audience: str = "client",
    _: None = Depends(doc_guard),
    lang: str = Depends(request_lang),
) -> Response:
    """PDF-документация.

    audience=client — то, что покупает клиент: чертежи, размеры,
    деталировка и ИТОГОВАЯ цена без разбора себестоимости.
    audience=master — рабочий комплект мастера: плюс раскрой листов
    и полная смета с его расценками.

    Доступ проверяет `doc_guard`: на площадке документация платная,
    локально (без MEBEL_DOC_TOKEN) отдаётся как раньше.
    """
    try:
        product, geometry = _build_any(params)
        cutting = optimize_cutting(product.panels)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        generate_pdf(product, cutting, tmp.name, material_prices(),
                     geometry=geometry, audience=audience,
                     profile=get_profile(profile), lang=lang)
        tmp.seek(0)
        content = open(tmp.name, "rb").read()

    filename = f"{params.product_type}_{params.width}x{params.height}x{params.depth}.pdf"
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------
# Дашборд каталога: материалы, фурнитура, наполнение.
# ПОЧЕМУ здесь: ядро не должно знать ни про HTTP, ни про файлы —
# оно берёт данные из словарей, а наполняет их этот слой.
# ---------------------------------------------------------------


class AdminCatalog(BaseModel):
    """Полный каталог для дашборда (в том числе скрытое от клиента)."""

    materials: list[Material]
    fittings: list[FittingItem]
    accessories: list[Accessory]
    # Производственные параметры цеха + их описания для интерфейса
    settings: dict
    setting_specs: list[SettingSpec]
    # Профили мастеров + описания полей расценок
    profiles: list[PriceProfile]
    rate_specs: list[list[str]]


class TextureUpload(BaseModel):
    """Фото декора приходит base64-строкой.

    Так фронт отправляет файл обычным JSON — без multipart-зависимости
    на сервере и без отдельного файлового хранилища.
    """

    # "data:image/jpeg;base64,...." или голый base64
    data: str
    filename: str = "decor.jpg"


@app.get("/api/admin/catalog", response_model=AdminCatalog)
def admin_catalog(_: None = Depends(admin_guard)) -> AdminCatalog:
    from core.models.settings import SETTINGS as live
    return AdminCatalog(
        materials=list(MATERIALS.values()),
        fittings=list(FITTINGS.values()),
        accessories=list(ACCESSORIES.values()),
        settings=live.model_dump(),
        setting_specs=SPECS,
        profiles=list(PROFILES.values()),
        rate_specs=[list(r) for r in RATE_SPECS],
    )


@app.put("/api/admin/materials/{material_id}", response_model=Material)
def admin_save_material(
    material_id: str, item: Material, _: None = Depends(admin_guard),
) -> Material:
    """Создать или изменить декор. id в пути — источник истины."""
    item = item.model_copy(update={"id": material_id})
    MATERIALS[material_id] = item
    save_materials()
    return item


@app.delete("/api/admin/materials/{material_id}")
def admin_delete_material(
    material_id: str, _: None = Depends(admin_guard),
) -> dict:
    """Убрать декор из каталога вместе с его фото.

    Если поставщик перестал возить декор — он исчезает из выбора,
    но уже сохранённые проекты клиентов не ломаются: ядро отдаёт
    понятную ошибку «Материал не найден», а не падает.
    """
    if material_id not in MATERIALS:
        raise HTTPException(status_code=404, detail="Декор не найден")
    del MATERIALS[material_id]
    delete_texture(material_id)
    save_materials()
    return {"deleted": material_id}


@app.post("/api/admin/materials/{material_id}/texture",
          response_model=Material)
def admin_upload_texture(
    material_id: str, body: TextureUpload, _: None = Depends(admin_guard),
) -> Material:
    """Загрузить фото листа — оно станет текстурой в 3D."""
    if material_id not in MATERIALS:
        raise HTTPException(status_code=404, detail="Декор не найден")
    raw_b64 = body.data.split(",", 1)[-1]   # срезаем data:image/...;base64,
    try:
        raw = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise HTTPException(status_code=422, detail="Не похоже на картинку")
    ext = body.filename.rsplit(".", 1)[-1] if "." in body.filename else "jpg"
    try:
        url = save_texture(material_id, ext, raw)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    item = MATERIALS[material_id].model_copy(update={"texture_url": url})
    MATERIALS[material_id] = item
    save_materials()
    return item


@app.delete("/api/admin/materials/{material_id}/texture",
            response_model=Material)
def admin_delete_texture(
    material_id: str, _: None = Depends(admin_guard),
) -> Material:
    """Снять фото: декор останется, в 3D вернётся базовый цвет."""
    if material_id not in MATERIALS:
        raise HTTPException(status_code=404, detail="Декор не найден")
    delete_texture(material_id)
    item = MATERIALS[material_id].model_copy(update={"texture_url": None})
    MATERIALS[material_id] = item
    save_materials()
    return item


@app.put("/api/admin/fittings/{fitting_id}", response_model=FittingItem)
def admin_save_fitting(
    fitting_id: str, item: FittingItem, _: None = Depends(admin_guard),
) -> FittingItem:
    item = item.model_copy(update={"id": fitting_id})
    FITTINGS[fitting_id] = item
    save_fittings()
    return item


@app.delete("/api/admin/fittings/{fitting_id}")
def admin_delete_fitting(
    fitting_id: str, _: None = Depends(admin_guard),
) -> dict:
    if fitting_id not in FITTINGS:
        raise HTTPException(status_code=404, detail="Позиция не найдена")
    del FITTINGS[fitting_id]
    save_fittings()
    return {"deleted": fitting_id}


@app.put("/api/admin/accessories/{accessory_id}", response_model=Accessory)
def admin_save_accessory(
    accessory_id: str, item: Accessory, _: None = Depends(admin_guard),
) -> Accessory:
    item = item.model_copy(update={"id": accessory_id})
    ACCESSORIES[accessory_id] = item
    save_accessories()
    return item


@app.delete("/api/admin/accessories/{accessory_id}")
def admin_delete_accessory(
    accessory_id: str, _: None = Depends(admin_guard),
) -> dict:
    if accessory_id not in ACCESSORIES:
        raise HTTPException(status_code=404, detail="Позиция не найдена")
    del ACCESSORIES[accessory_id]
    save_accessories()
    return {"deleted": accessory_id}


# ---------------------------------------------------------------
# Личный кабинет мастера: свои расценки и своя наценка.
# Каждый мастер площадки настраивает цены под себя — админ
# маркетплейса в них не лезет.
# ---------------------------------------------------------------


class MasterCard(BaseModel):
    """Мастер НА ВИТРИНЕ: только то, что можно показать клиенту.

    Расценок здесь нет сознательно. Стоимость распила, наценка и
    закупочная скидка — коммерческая тайна мастера: по ним конкурент
    подстроит свою цену, а клиент начнёт торговаться.
    """

    id: str
    master_name: str
    city: str = ""


@app.get("/api/masters", response_model=list[MasterCard])
def masters_list() -> list[MasterCard]:
    """Мастера площадки для витрины — без расценок.

    Раньше эндпоинт отдавал профиль целиком вместе с `rates`: в коде
    стояла заглушка `... if False else p`, которая никогда не срезала
    расценки. Теперь наружу уходит отдельная модель, и добавить в неё
    лишнее поле случайно нельзя.
    """
    return [
        MasterCard(id=p.id, master_name=p.master_name, city=p.city)
        for p in active_profiles()
    ]


@app.get("/api/master/{profile_id}", response_model=PriceProfile)
def master_profile(
    profile_id: str, _: None = Depends(admin_guard),
) -> PriceProfile:
    """Профиль с расценками — только по токену.

    Клиенту достаточно `/api/masters` (имя и город) и `/quotes` (цена).
    """
    if profile_id not in PROFILES:
        raise HTTPException(status_code=404, detail="Мастер не найден")
    return PROFILES[profile_id]


@app.put("/api/master/{profile_id}", response_model=PriceProfile)
def master_save(
    profile_id: str, profile: PriceProfile, _: None = Depends(admin_guard),
) -> PriceProfile:
    """Сохранить расценки и наценку мастера.

    ⚠️ Был единственным изменяющим эндпоинтом БЕЗ охраны: любой мог
    переписать наценку любого мастера площадки, то есть управлять
    ценами конкурентов. Теперь нужен токен.

    Когда появится авторизация платформы, сюда встанет проверка
    «мастер правит СВОЙ профиль» по JWT — тогда мастер настроит цены
    сам, без администратора. Дашборд уже присылает X-Admin-Token,
    поэтому вкладка «Мастера» работает как раньше.
    """
    return save_profile(profile.model_copy(update={"id": profile_id}))


@app.delete("/api/master/{profile_id}")
def master_delete(
    profile_id: str, _: None = Depends(admin_guard),
) -> dict:
    """Убрать мастера с площадки (только админ маркетплейса)."""
    if not delete_profile(profile_id):
        raise HTTPException(
            status_code=400,
            detail="Профиль площадки удалить нельзя")
    return {"deleted": profile_id}


@app.post("/api/product/quotes")
def product_quotes(params: ProductParams) -> list[dict]:
    """Предложения мастеров по одному проекту — «кто и за сколько».

    Клиент видит имя, город и ЦЕНУ. Себестоимость и расценки
    не раскрываются: это коммерческая тайна мастера.
    """
    try:
        product, _geom = _build_any(params)
        cutting = optimize_cutting(product.panels)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    materials, fittings = _base_costs(product, cutting)
    out = []
    for pr in active_profiles():
        fe = full_estimate(product, materials, fittings, pr)
        out.append({
            "profile_id": pr.id, "master_name": pr.master_name,
            "city": pr.city, "price": fe.total,
        })
    return sorted(out, key=lambda x: x["price"])


# ---------------------------------------------------------------
# Проекты клиентов: сохранить нарисованную мебель и вернуться к ней.
# Это фундамент платформы: заказ по концепции создаётся ИЗ ПРОЕКТА,
# мастера смотрят проект, к нему привязываются ставки и документация.
# ---------------------------------------------------------------


def client_id(
    x_client_id: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> str:
    """Владелец проектов.

    ВОШЁЛ — проекты его: владелец становится `user:<id>`, и мебель
    открывается с любого устройства, где он вошёл. Это ровно то, о чём
    просил автор проекта: «все шаги должны сохраняться у зарегистрированного
    пользователя».

    НЕ ВОШЁЛ — анонимный id браузера. Гость обязан работать: конструктор
    бесплатный и без регистрации, а нарисованное не должно пропадать до
    входа. При входе такие проекты переносятся (`/api/projects/adopt`).
    """
    from api.auth import read_token

    if authorization and authorization.lower().startswith("bearer "):
        payload = read_token(authorization[7:].strip())
        if payload and payload.get("uid"):
            return f"user:{payload['uid']}"
    return (x_client_id or "").strip()[:64]


class ProjectIn(BaseModel):
    """Что присылает конструктор при сохранении.

    Тип изделия приходит КЛЮЧОМ, габариты числами — то есть в виде, не
    зависящем от языка автора. Благодаря этому проект, нарисованный
    китайцем, читается узбекским мастером без переводчика.
    """

    name: str = "Мой проект"
    product_type: str = ""
    width: int = 0
    height: int = 0
    depth: int = 0
    price: int = 0
    # Полное состояние конструктора, обязательно с полем version
    scene: dict


@app.get("/api/projects", response_model=list[ProjectCard])
def projects_list(
    owner: str = Depends(client_id), lang: str = Depends(request_lang),
) -> list[ProjectCard]:
    """Мои проекты — без сцен, чтобы список открывался мгновенно."""
    return project_store.list_for(owner, lang)


@app.get("/api/projects/feed", response_model=list[ProjectCard])
def projects_feed(lang: str = Depends(request_lang)) -> list[ProjectCard]:
    """Лента заказов для мастеров — прообраз биржи из концепции.

    ГЛАВНОЕ ЗДЕСЬ: подпись собирается на языке МАСТЕРА, а не автора.
    Клиент из Китая нарисовал шкаф — мастер в Ташкенте открывает ленту и
    видит «Ochiladigan shkaf 1800x2200x560», а не иероглифы. Дальше он
    жмёт «рассчитать» и получает деталировку тоже на своём языке:
    в проекте хранятся ключи и цифры, а не переведённый текст.
    """
    return project_store.list_all(lang)


@app.post("/api/projects", response_model=SavedProject)
def project_create(
    body: ProjectIn, owner: str = Depends(client_id),
) -> SavedProject:
    """Сохранить новый проект."""
    if project_store.count_for(owner) >= project_store.MAX_PER_OWNER:
        raise HTTPException(
            status_code=409,
            detail=f"Больше {project_store.MAX_PER_OWNER} проектов не "
                   f"хранится — удалите ненужные")
    try:
        project = SavedProject(
            id=project_store.new_id(), owner=owner,
            name=body.name, product_type=body.product_type,
            width=body.width, height=body.height, depth=body.depth,
            price=body.price, scene=body.scene,
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return project_store.save(project)


def _owned(project_id: str, owner: str) -> SavedProject:
    """Проект владельца или понятная ошибка."""
    try:
        project = project_store.load(project_id)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    if project is None:
        raise HTTPException(status_code=404, detail="Проект не найден")
    # Проекты, сохранённые до появления владельцев, доступны всем:
    # ломать чужую работу обратной совместимостью нельзя
    if project.owner and project.owner != owner:
        raise HTTPException(status_code=403, detail="Это не ваш проект")
    return project


@app.get("/api/projects/{project_id}", response_model=SavedProject)
def project_load(
    project_id: str, owner: str = Depends(client_id),
) -> SavedProject:
    """Открыть проект — конструктор развернёт сцену как была."""
    return _owned(project_id, owner)


@app.put("/api/projects/{project_id}", response_model=SavedProject)
def project_update(
    project_id: str, body: ProjectIn, owner: str = Depends(client_id),
) -> SavedProject:
    """Перезаписать проект (кнопка «Сохранить» в открытом проекте)."""
    current = _owned(project_id, owner)
    try:
        updated = current.model_copy(update={
            "name": body.name, "product_type": body.product_type,
            "width": body.width, "height": body.height, "depth": body.depth,
            "price": body.price,
            "scene": SavedProject(
                id=current.id, scene=body.scene).scene,
        })
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return project_store.save(updated)


@app.delete("/api/projects/{project_id}")
def project_delete(
    project_id: str, owner: str = Depends(client_id),
) -> dict:
    _owned(project_id, owner)
    project_store.remove(project_id)
    return {"deleted": project_id}


@app.post("/api/projects/adopt")
def projects_adopt(
    x_client_id: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    """Перенести проекты гостя вошедшему пользователю.

    ЗАЧЕМ. Клиент час рисует кухню НЕ ЗАРЕГИСТРИРОВАННЫМ — так и
    задумано, конструктор бесплатный. Потом входит, чтобы сохранить
    заказ. Если в этот момент его работа останется «на анонимном
    браузере», он её потеряет и уйдёт. Поэтому при входе проекты
    переезжают к пользователю.
    """
    from api.auth import read_token

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Нужен вход")
    payload = read_token(authorization[7:].strip())
    if not payload or not payload.get("uid"):
        raise HTTPException(status_code=401, detail="Токен недействителен")

    anon = (x_client_id or "").strip()[:64]
    if not anon or anon.startswith("user:"):
        return {"moved": 0}

    moved = project_store.change_owner(anon, f"user:{payload['uid']}")
    return {"moved": moved}


@app.post("/api/admin/sync/{section}")
def admin_sync(section: str, _: None = Depends(admin_guard)) -> dict:
    """Добрать заводские позиции, которых нет в каталоге.

    Обновили конструктор — новые декоры и фурнитура приезжают сюда,
    а ваши цены и правки остаются на месте.
    """
    syncs = {
        "materials": sync_materials,
        "fittings": sync_fittings,
        "accessories": sync_accessories,
    }
    if section not in syncs:
        raise HTTPException(status_code=404, detail="Нет такого раздела")
    return {"section": section, "added": syncs[section]()}


@app.put("/api/admin/settings")
def admin_save_settings(
    values: ProductionSettings, _: None = Depends(admin_guard),
) -> dict:
    """Сохранить производственные параметры цеха.

    Значения сразу раскладываются по константам ядра — следующий
    расчёт уже по новым правилам, перезапуск не нужен.
    """
    save_settings(values)
    return values.model_dump()


@app.post("/api/admin/reset/{section}")
def admin_reset(section: str, _: None = Depends(admin_guard)) -> dict:
    """Вернуть раздел к заводскому состоянию (страховка от ошибки)."""
    resets = {
        "materials": reset_materials,
        "fittings": reset_fittings,
        "accessories": reset_accessories,
        "settings": reset_settings,
        "profiles": reset_profiles,
    }
    if section not in resets:
        raise HTTPException(status_code=404, detail="Нет такого раздела")
    resets[section]()
    return {"reset": section}


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


# ---------------------------------------------------------------
# Раздача собранного сайта.
#
# ПОЧЕМУ ЭТО ЗДЕСЬ, А НЕ В NGINX. На домашнем сервере один контейнер
# лучше двух: меньше портов, меньше того, что может отвалиться по
# отдельности. Когда появится реальный домен и сертификат, впереди
# встанет обратный прокси — этот код ему не помешает.
#
# ⚠️ БЛОК ДОЛЖЕН ИДТИ ПОСЛЕ ВСЕХ /api-маршрутов: catch-all перехватывает
# всё подряд и, стоя выше, съел бы API целиком.
# ---------------------------------------------------------------
_DIST = os.path.join(os.path.dirname(os.path.dirname(__file__)), "web", "dist")

if os.path.isdir(_DIST):
    from fastapi.responses import FileResponse

    class CachedStatic(StaticFiles):
        """Статика с длинным кешем.

        ПОЧЕМУ ЭТО БЕЗОПАСНО. Vite кладёт в имя файла хеш содержимого:
        `index-Dq9UjsIZ.js`. Изменился код — изменилось имя, и браузер
        скачает новый файл. Значит старый можно кешировать хоть на год:
        протухнуть он не может по построению.

        ЧТО ЭТО ДАЁТ. Второй заход на сайт не тянет мегабайт заново —
        особенно важно через Tailscale-ретранслятор и на мобильном
        интернете, где каждый мегабайт стоит денег.
        """

        async def get_response(self, path: str, scope):    # type: ignore[override]
            response = await super().get_response(path, scope)
            response.headers["Cache-Control"] = (
                "public, max-age=31536000, immutable")
            return response

    app.mount("/assets", CachedStatic(directory=os.path.join(_DIST, "assets")),
              name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str) -> Response:
        """Отдать index.html на любой путь сайта.

        Маршруты сайта (`/`, `/constructor`) разбирает сам фронт в
        браузере. Сервер про них не знает и знать не должен: иначе
        каждая новая страница требовала бы правки бэкенда.

        Файлы (иконка, манифест) отдаём как есть, если они лежат в dist.
        """
        candidate = os.path.normpath(os.path.join(_DIST, full_path))
        # normpath + проверка префикса: без неё запрос вида
        # `../../etc/passwd` вылез бы из папки сайта
        if (full_path and candidate.startswith(_DIST)
                and os.path.isfile(candidate)):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_DIST, "index.html"))
