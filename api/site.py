"""API сайта: исполнители, реклама, вход.

ОТДЕЛЬНЫЙ РОУТЕР, а не всё в api/main.py — тот про конструктор
(расчёт, раскрой, PDF). Сайт про людей и деньги. Смешивать нельзя:
конструктор должен работать, даже когда база лежит.

ЧТО ДЕЛАЕТ САЙТ, ЕСЛИ БАЗА НЕДОСТУПНА. Отдаёт пустые списки, а не 500.
Домашний сервер иногда перезагружают, и клиент в этот момент должен
увидеть работающий конструктор с пустыми колонками, а не белый экран.
"""

import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from api.admin import ensure_owner_role
from api.auth import current_user_id, issue_token, verify_telegram
from db.deps import get_session
from db.models import AdBanner, AdScope, PerformerProfile, Role, User

router = APIRouter(prefix="/api/site", tags=["site"])


# ---------------------------------------------------------------
# Исполнители на главной
# ---------------------------------------------------------------

class PerformerOut(BaseModel):
    """Карточка исполнителя для витрины.

    Ни телефона, ни Telegram здесь НЕТ. Контакты открываются только
    внутри сделки — это главная защита площадки от обхода.
    """

    id: int
    name: str
    city: str = ""
    rating: float = 0
    orders: int = 0
    top: bool = False
    kind: str                     # master | factory
    specialization: str | None = None
    # Для слайдера на главной: лицо, рассказ о себе и работы.
    # Именно работы клиент и выбирает — имя со звёздами ему ничего
    # не говорит, пока он не увидел кухню
    about: str = ""
    photo: str | None = None
    photos: list[str] = []
    user_id: int = 0              # кому писать в чат


def _card(profile: PerformerProfile) -> PerformerOut:
    name = profile.shop_name or profile.user.full_name or "—"
    # Портфолио хранится JSONB-списком: там могут оказаться и строки,
    # и объекты {url: ...} — витрине нужны ссылки
    shots: list[str] = []
    for item in (profile.portfolio or []):
        if isinstance(item, str):
            shots.append(item)
        elif isinstance(item, dict) and item.get("url"):
            shots.append(str(item["url"]))
    return PerformerOut(
        id=profile.id, name=name, city=profile.city or "",
        rating=float(profile.rating or 0), orders=profile.orders_done or 0,
        top=bool(profile.is_top), kind=profile.user.role.value,
        specialization=profile.specialization,
        about=profile.about or "", photo=profile.user.photo_url,
        photos=shots[:5], user_id=profile.user_id,
    )


@router.get("/performers", response_model=list[PerformerOut])
def performers(
    kind: str = "master",
    region: str | None = None,
    city: str | None = None,
    limit: int = 10,
    session: Session = Depends(get_session),
) -> list[PerformerOut]:
    """Исполнители с высоким рейтингом.

    СВОИ ВПЕРЁД: если передан город, сначала идут те, кто рядом. Мебель
    не возят через полстраны, и мастер из своего города для клиента
    ценнее мастера с рейтингом чуть выше, но из другой области.
    """
    if kind not in ("master", "factory"):
        raise HTTPException(status_code=422, detail="kind: master|factory")

    try:
        query = (
            select(PerformerProfile)
            .join(User)
            .where(
                User.role == Role(kind),
                User.is_active.is_(True),
                PerformerProfile.is_approved.is_(True),
            )
        )
        if region:
            query = query.where(PerformerProfile.region == region)
        # Свой город первым, затем по рейтингу
        near = (PerformerProfile.city == city) if city else None
        order = [PerformerProfile.rating.desc(),
                 PerformerProfile.orders_done.desc()]
        if near is not None:
            query = query.order_by(near.desc(), *order)
        else:
            query = query.order_by(*order)
        rows = session.execute(query.limit(min(limit, 50))).scalars().all()
        return [_card(p) for p in rows]
    except Exception:      # noqa: BLE001 — база лежит, сайт живёт
        return []


# ---------------------------------------------------------------
# Реклама по месту
# ---------------------------------------------------------------

class AdOut(BaseModel):
    id: int
    title: str
    price: str = ""
    shop: str = ""
    image: str = ""
    url: str = ""
    scope: str = "city"


@router.get("/ads", response_model=list[AdOut])
def ads(
    region: str | None = None,
    city: str | None = None,
    district: str | None = None,
    limit: int = 5,
    session: Session = Depends(get_session),
) -> list[AdOut]:
    """Баннеры для места — каскадом: район → город → область.

    ПОЧЕМУ КАСКАДОМ. В районе может быть куплен один слот из пяти.
    Оставить четыре пустыми — потерять деньги; показать вместо них
    баннеры города и области — заполнить витрину и не обмануть никого:
    все эти салоны действительно доступны клиенту.
    """
    try:
        now = datetime.now(timezone.utc)
        conditions = []
        if district:
            conditions.append(
                (AdBanner.scope == AdScope.district)
                & (AdBanner.district == district))
        if city:
            conditions.append(
                (AdBanner.scope == AdScope.city) & (AdBanner.city == city))
        if region:
            conditions.append(
                (AdBanner.scope == AdScope.region)
                & (AdBanner.region == region))
        if not conditions:
            return []

        rows = session.execute(
            select(AdBanner)
            .where(
                AdBanner.is_active.is_(True),
                or_(AdBanner.shows_until.is_(None), AdBanner.shows_until > now),
                or_(*conditions),
            )
            # Точность важнее широты: сначала район, потом город, потом
            # область. Клиенту полезнее сосед, чем салон на другом конце
            .order_by(
                func.array_position(
                    func.cast(
                        func.array(["district", "city", "region"]),
                        AdBanner.scope.type),
                    AdBanner.scope,
                ).asc().nullslast(),
                AdBanner.created_at.desc(),
            )
            .limit(min(limit, 20))
        ).scalars().all()
        return [
            AdOut(id=a.id, title=a.title, price=a.price, shop=a.shop,
                  image=a.image_url, url=a.url, scope=a.scope.value)
            for a in rows
        ]
    except Exception:      # noqa: BLE001
        return []


# ---------------------------------------------------------------
# Вход через Telegram
# ---------------------------------------------------------------

class TelegramLogin(BaseModel):
    """Данные от виджета Telegram. Поля приходят как есть."""

    id: int
    first_name: str = ""
    last_name: str = ""
    username: str | None = None
    photo_url: str | None = None
    auth_date: int
    hash: str


class MeOut(BaseModel):
    id: int
    name: str
    role: str
    username: str | None = None
    photo_url: str | None = None
    # Место нужно кабинету: по нему подбираются мастера и реклама
    region: str | None = None
    city: str | None = None
    district: str | None = None
    token: str | None = None
    # Подана ли заявка на роль исполнителя: кабинет показывает
    # «заявка на рассмотрении» вместо кнопки, чтобы человек не жал её
    # по второму разу и не думал, что его не услышали
    wants_role: str | None = None


@router.post("/auth/telegram", response_model=MeOut)
def login_telegram(
    body: TelegramLogin, session: Session = Depends(get_session),
) -> MeOut:
    """Вход или регистрация одним действием.

    Отдельной «регистрации» нет специально: человек нажал кнопку в
    Telegram — он уже наш пользователь. Лишний шаг с формой отпугивает
    половину людей, а ничего нового мы в нём не узнаём.
    """
    verify_telegram(body.model_dump())

    user = session.execute(
        select(User).where(User.tg_id == body.id)).scalar_one_or_none()
    full_name = " ".join(x for x in (body.first_name, body.last_name) if x)

    if user is None:
        # Новый человек — по умолчанию КЛИЕНТ. Мастером становятся
        # заявкой и модерацией: пускать на площадку исполнителем без
        # проверки нельзя, за брак отвечает репутация площадки
        user = User(
            tg_id=body.id, tg_username=body.username,
            full_name=full_name or "Клиент",
            photo_url=body.photo_url, role=Role.client,
        )
        session.add(user)
    else:
        # Имя и фото могли поменяться в Telegram — подтягиваем
        user.full_name = full_name or user.full_name
        user.tg_username = body.username or user.tg_username
        user.photo_url = body.photo_url or user.photo_url
        user.last_seen = datetime.now(timezone.utc)

    # Владелец площадки узнаётся по telegram-id из MEBEL_ADMIN_TG и
    # получает роль админа сам. Иначе после переустановки сервера он
    # остаётся без доступа к собственной площадке
    ensure_owner_role(user)

    session.commit()
    session.refresh(user)

    return MeOut(
        id=user.id, name=user.full_name, role=user.role.value,
        username=user.tg_username, photo_url=user.photo_url,
        region=user.region, city=user.city, district=user.district, token=issue_token(user.id, user.role.value),
        wants_role=user.wants_role.value if user.wants_role else None,
    )


class TgStartOut(BaseModel):
    """Ссылка входа через бота."""

    code: str
    link: str
    bot: str


@router.post("/auth/tg-start", response_model=TgStartOut)
def tg_start(session: Session = Depends(get_session)) -> TgStartOut:
    """Начать вход: выдать код и ссылку на бота.

    ПОЧЕМУ НЕ ВИДЖЕТ TELEGRAM. Официальный виджет требует ДОМЕН —
    на IP-адресе он логин не отдаёт. Этот путь работает и в локальной
    сети: человек жмёт «Start» у бота, и его id приходит нам от самого
    Telegram, минуя браузер. Подделать нельзя.
    """
    import secrets

    from api.auth import bot_token
    from db.models import LoginTicket

    if not bot_token():
        raise HTTPException(
            status_code=503,
            detail="Вход через Telegram не настроен: нет токена бота")

    bot = os.environ.get("MEBEL_TG_BOT", "").lstrip("@")
    if not bot:
        raise HTTPException(
            status_code=503,
            detail="Вход не настроен: не указано имя бота (MEBEL_TG_BOT)")

    # 16 байт случайности: подобрать невозможно, а в ссылку влезает
    code = secrets.token_urlsafe(16)
    session.add(LoginTicket(code=code))
    session.commit()

    return TgStartOut(
        code=code, bot=bot, link=f"https://t.me/{bot}?start={code}")


class TgPollOut(BaseModel):
    """Состояние входа: ждём человека или уже пустили."""

    status: str                  # waiting | ready | expired
    user: MeOut | None = None


@router.get("/auth/tg-poll", response_model=TgPollOut)
def tg_poll(
    code: str, session: Session = Depends(get_session),
) -> TgPollOut:
    """Проверить, нажал ли человек «Start» у бота.

    Билет СГОРАЕТ после выдачи токена: подсмотренная ссылка второй раз
    не сработает.
    """
    from api.tgbot import TICKET_TTL
    from db.models import LoginTicket

    ticket = session.execute(
        select(LoginTicket).where(LoginTicket.code == code)
    ).scalar_one_or_none()

    if ticket is None or ticket.is_used:
        return TgPollOut(status="expired")

    age = (datetime.now(timezone.utc) - ticket.created_at).total_seconds()
    if age > TICKET_TTL:
        return TgPollOut(status="expired")

    if ticket.user_id is None:
        return TgPollOut(status="waiting")

    user = session.get(User, ticket.user_id)
    if user is None:
        return TgPollOut(status="expired")

    ticket.is_used = True
    ensure_owner_role(user)
    session.commit()

    return TgPollOut(status="ready", user=MeOut(
        id=user.id, name=user.full_name, role=user.role.value,
        username=user.tg_username, photo_url=user.photo_url,
        region=user.region, city=user.city, district=user.district,
        token=issue_token(user.id, user.role.value),
        wants_role=user.wants_role.value if user.wants_role else None,
    ))


@router.get("/me", response_model=MeOut | None)
def me(
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> MeOut | None:
    """Кто вошёл. Гость — null, а не ошибка: сайт работает и без входа.

    ⚠️ РОЛЬ ОТДАЁТСЯ ИЗ БАЗЫ, А НЕ ИЗ ТОКЕНА. Токен подписан нами, но
    роль в нём — снимок на момент входа. Выдали человеку мастера — он
    обязан увидеть это, обновив страницу, а не через месяц, когда
    истечёт токен.
    """
    if user_id is None:
        return None
    user = session.get(User, user_id)
    if user is None or not user.is_active:
        return None

    # Владелец площадки узнаётся по MEBEL_ADMIN_TG и получает роль сам.
    # Проверяем именно ЗДЕСЬ, а не только при входе: переменную задают
    # уже после того, как владелец вошёл в первый раз
    if ensure_owner_role(user):
        session.commit()

    return MeOut(
        id=user.id, name=user.full_name, role=user.role.value,
        username=user.tg_username, photo_url=user.photo_url,
        region=user.region, city=user.city, district=user.district,
        wants_role=user.wants_role.value if user.wants_role else None,
    )


class MeIn(BaseModel):
    """Что человек вправе менять о себе сам.

    Роли здесь нет намеренно: её выдаёт администратор. Имя и фото
    приходят из Telegram, но имя можно поправить — в Telegram человек
    мог подписаться «Азиз 🔥», а мастеру и клиенту нужно настоящее.
    """

    full_name: str = Field(default="", max_length=255)
    region: str | None = Field(default=None, max_length=64)
    city: str | None = Field(default=None, max_length=64)
    district: str | None = Field(default=None, max_length=128)


@router.put("/me", response_model=MeOut)
def update_me(
    body: MeIn,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> MeOut:
    """Сохранить своё имя и место.

    ЗАЧЕМ МЕСТО КЛИЕНТУ. По нему подбираются мастера и реклама: мебель
    не возят через полстраны. Раньше место жило только в браузере
    (localStorage) и терялось при смене устройства.
    """
    if user_id is None:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    user = session.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")

    name = body.full_name.strip()
    if name:
        user.full_name = name
    user.region = body.region or None
    user.city = body.city or None
    user.district = body.district or None
    session.commit()
    session.refresh(user)

    return MeOut(
        id=user.id, name=user.full_name, role=user.role.value,
        username=user.tg_username, photo_url=user.photo_url,
        region=user.region, city=user.city, district=user.district,
        wants_role=user.wants_role.value if user.wants_role else None,
    )


class ApplyIn(BaseModel):
    """Кем человек хочет работать на площадке."""

    role: str          # master | factory


@router.post("/apply", response_model=MeOut)
def apply_for_role(
    body: ApplyIn,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> MeOut:
    """Заявка «хочу принимать заказы».

    ЗАЧЕМ ОНА НУЖНА. Роль исполнителя — это допуск: за брак мастера
    отвечает репутация площадки. Но заставлять человека искать телефон
    владельца — верный способ его потерять. Он жмёт кнопку, заявка
    попадает администратору, тот смотрит и решает.

    Заявка НЕ меняет роль сама. Всё, что она делает, — ставит человека
    в очередь на рассмотрение.
    """
    if user_id is None:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    if body.role not in ("master", "factory"):
        raise HTTPException(
            status_code=422, detail="Роль: master или factory")

    user = session.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    if user.role in (Role.master, Role.factory, Role.admin):
        raise HTTPException(
            status_code=422, detail="У вас уже есть роль исполнителя")

    user.wants_role = Role(body.role)
    session.commit()
    session.refresh(user)

    # Владельцу — сигнал в Telegram: заявка, о которой никто не узнал,
    # это потерянный мастер
    _notify_admins(session, user)

    return MeOut(
        id=user.id, name=user.full_name, role=user.role.value,
        username=user.tg_username, photo_url=user.photo_url,
        region=user.region, city=user.city, district=user.district,
        wants_role=user.wants_role.value if user.wants_role else None,
    )


def _notify_admins(session: Session, applicant: User) -> None:
    """Сообщить администраторам о новой заявке. Ошибку глотаем."""
    try:
        from api.tgbot import send_message

        who = applicant.full_name or "Без имени"
        kind = ("мастером" if applicant.wants_role == Role.master
                else "производителем")
        admins = session.execute(
            select(User).where(User.role == Role.admin)).scalars().all()
        for admin in admins:
            if admin.tg_id:
                send_message(
                    admin.tg_id,
                    f"📝 <b>{who}</b> хочет стать {kind}.\n"
                    "Откройте кабинет → «Люди», чтобы решить.")
    except Exception:      # noqa: BLE001 — заявка важнее уведомления
        pass


@router.get("/health")
def site_health(session: Session = Depends(get_session)) -> dict:
    """Живость базы — для проверки после деплоя."""
    from sqlalchemy import text
    try:
        session.execute(text("SELECT 1"))
        users = session.execute(
            select(func.count()).select_from(User)).scalar_one()
        return {"db": "ok", "users": users}
    except Exception as e:      # noqa: BLE001
        return {"db": "down", "error": str(e)[:200]}
