"""Кабинет исполнителя: свой профиль и портфолио работ.

ЗАЧЕМ ЭТО НУЖНО ИМЕННО СЕЙЧАС. Витрина на главной показывает работы
мастера — и до этого файла показывать было нечего: загрузить их было
неоткуда. Фото работ и есть то, чем мастер продаёт себя; имя со
звёздами клиенту не говорит ничего.

ПРАВИТЬ МОЖНО ТОЛЬКО СВОЁ. Все запросы здесь берут id из токена, а не
из тела: пришли id профиля параметром — и любой вошедший переписал бы
чужую витрину, подняв себе рейтинг и стерев чужие работы.

ЧЕГО ЗДЕСЬ НЕТ И НЕ БУДЕТ. Рейтинга, числа заказов и флага «одобрен».
Это оценка площадки, а не заявление о себе: разреши мастеру писать
свой рейтинг — витрина превратится в базар, где у всех пять звёзд.
"""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.auth import current_user_id
from core.storage import (
    PORTFOLIO_MAX,
    delete_portfolio_shot,
    save_portfolio_shot,
)
from db.deps import get_session
from db.models import PerformerProfile, Role, User

router = APIRouter(prefix="/api/site/profile", tags=["profile"])


class ProfileOut(BaseModel):
    """Профиль глазами его владельца.

    В отличие от карточки на витрине, здесь видно и то, что клиенту
    не показывают: одобрен ли профиль модерацией и принимает ли
    заказы. Мастер должен понимать, почему его нет на главной.
    """

    id: int
    role: str
    shop_name: str = ""
    about: str = ""
    specialization: str | None = None
    region: str | None = None
    city: str | None = None
    district: str | None = None
    portfolio: list[str] = []
    rating: float = 0
    orders: int = 0
    is_approved: bool = False
    accepts_orders: bool = True
    limit: int = PORTFOLIO_MAX


class ProfileIn(BaseModel):
    """Что мастер вправе менять сам."""

    shop_name: str = Field(default="", max_length=255)
    about: str = Field(default="", max_length=2000)
    specialization: str | None = Field(default=None, max_length=128)
    region: str | None = Field(default=None, max_length=64)
    city: str | None = Field(default=None, max_length=64)
    district: str | None = Field(default=None, max_length=128)
    accepts_orders: bool = True


def _shots(profile: PerformerProfile) -> list[str]:
    """Ссылки на работы из JSONB-поля.

    Внутри могут лежать и строки, и объекты `{url: ...}` — формат
    менялся. Читаем оба, пишем строками.
    """
    out: list[str] = []
    for item in (profile.portfolio or []):
        if isinstance(item, str):
            out.append(item)
        elif isinstance(item, dict) and item.get("url"):
            out.append(str(item["url"]))
    return out


def _out(profile: PerformerProfile, user: User) -> ProfileOut:
    return ProfileOut(
        id=profile.id, role=user.role.value,
        shop_name=profile.shop_name or "", about=profile.about or "",
        specialization=profile.specialization,
        region=profile.region, city=profile.city, district=profile.district,
        portfolio=_shots(profile),
        rating=float(profile.rating or 0), orders=profile.orders_done or 0,
        is_approved=bool(profile.is_approved),
        accepts_orders=bool(profile.accepts_orders),
    )


def _mine(
    user_id: int | None, session: Session, create: bool = False,
) -> tuple[PerformerProfile, User]:
    """Мой профиль исполнителя.

    Клиенту профиля не полагается: он ничего не производит. Чтобы стать
    мастером, роль меняет администратор — иначе на площадку зайдёт кто
    угодно, а за брак отвечать будет её репутация.
    """
    if user_id is None:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")

    user = session.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    if user.role not in (Role.master, Role.factory):
        raise HTTPException(
            status_code=403,
            detail="Кабинет исполнителя доступен мастерам и производителям")

    profile = session.execute(
        select(PerformerProfile).where(PerformerProfile.user_id == user.id)
    ).scalar_one_or_none()

    if profile is None:
        if not create:
            raise HTTPException(status_code=404, detail="Профиль не заведён")
        # Профиль заводится сам при первом входе в кабинет, но НЕ
        # одобренным: на витрину он попадёт после модерации
        profile = PerformerProfile(
            user_id=user.id, shop_name=user.full_name or "",
            region=user.region, city=user.city, district=user.district,
            portfolio=[],
        )
        session.add(profile)
        session.commit()
        session.refresh(profile)

    return profile, user


@router.get("/me", response_model=ProfileOut)
def my_profile(
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ProfileOut:
    """Мой профиль. Нет — заводим пустой, чтобы было куда грузить работы."""
    profile, user = _mine(user_id, session, create=True)
    return _out(profile, user)


@router.put("/me", response_model=ProfileOut)
def update_profile(
    body: ProfileIn,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ProfileOut:
    """Сохранить рассказ о себе, специализацию и географию."""
    profile, user = _mine(user_id, session, create=True)

    profile.shop_name = body.shop_name.strip()
    profile.about = body.about.strip()
    profile.specialization = (body.specialization or "").strip() or None
    profile.region = body.region or None
    profile.city = body.city or None
    profile.district = body.district or None
    profile.accepts_orders = body.accepts_orders
    session.commit()
    session.refresh(profile)
    return _out(profile, user)


@router.post("/portfolio", response_model=ProfileOut)
async def add_shot(
    file: UploadFile = File(...),
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ProfileOut:
    """Загрузить одну работу.

    По одному файлу за запрос, а не пачкой: мастер грузит с телефона
    по мобильному интернету, и оборвавшаяся отправка десяти фото
    подряд не должна терять все десять.
    """
    profile, user = _mine(user_id, session, create=True)

    shots = _shots(profile)
    if len(shots) >= PORTFOLIO_MAX:
        raise HTTPException(
            status_code=422,
            detail=f"В портфолио уже {PORTFOLIO_MAX} работ — "
                   "удалите лишнее, чтобы добавить новое")

    ext = (file.filename or "").rsplit(".", 1)[-1] if file.filename else ""
    raw = await file.read()
    try:
        url = save_portfolio_shot(user.id, ext, raw)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e

    # ⚠️ JSONB-список ПЕРЕПРИСВАИВАЕМ целиком. `append` к месту в
    # памяти SQLAlchemy не замечает — изменение молча не сохранится
    profile.portfolio = [*shots, url]
    session.commit()
    session.refresh(profile)
    return _out(profile, user)


@router.delete("/portfolio", response_model=ProfileOut)
def drop_shot(
    url: str,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ProfileOut:
    """Убрать работу из портфолио — вместе с файлом."""
    profile, user = _mine(user_id, session)

    shots = _shots(profile)
    if url not in shots:
        raise HTTPException(status_code=404, detail="Такой работы нет")

    profile.portfolio = [s for s in shots if s != url]
    session.commit()
    delete_portfolio_shot(user.id, url)
    session.refresh(profile)
    return _out(profile, user)


@router.post("/portfolio/order", response_model=ProfileOut)
def reorder(
    urls: list[str],
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ProfileOut:
    """Переставить работы: первая идёт на витрину крупным планом.

    Порядок решает мастер, а не случай: свою лучшую кухню он поставит
    первой, и именно её увидит клиент.
    """
    profile, user = _mine(user_id, session)
    known = set(_shots(profile))
    # Чужие ссылки не принимаем: так в портфолио не подсунуть картинку
    # с постороннего сайта
    profile.portfolio = [u for u in urls if u in known]
    session.commit()
    session.refresh(profile)
    return _out(profile, user)
