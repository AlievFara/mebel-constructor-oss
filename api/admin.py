"""Админка площадки: люди, роли, модерация профилей.

ЗАЧЕМ ЭТО ГЛАВНОЕ, ЧТО НАДО БЫЛО СДЕЛАТЬ. До этого файла площадка не
могла принять ни одного живого мастера: роль менялась только руками в
SQL, и флаг «одобрен» тоже. То есть человек регистрировался, заполнял
кабинет — и упирался в стену, а владелец не мог ему помочь, не открыв
базу. Всё остальное (витрина, чат, каталог) без этого просто не
работает.

⚠️ ПОЧЕМУ РОЛЬ НЕ ВЫДАЁТ САМ ЧЕЛОВЕК. За брак мастера отвечает
репутация ПЛОЩАДКИ: клиент, получивший кривой шкаф, уйдёт не от
мастера, а с сайта. Поэтому роль исполнителя — это допуск, который
выдаёт администратор, посмотрев на работы.

ЗАЩИТА. Все ручки здесь требуют роль `admin` — причём роль читается ИЗ
БАЗЫ, а не из токена. Токен подписан нами и подделать его нельзя, но
роль в нём — это снимок на момент входа: сняли человеку админа, а он
продолжает ходить со старым токеном ещё месяц. Из базы — значит
отозвали, и доступ закрылся в ту же секунду.
"""

import os

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from api.auth import current_user_id
from db.deps import get_session
from db.models import ChatMessage, PerformerProfile, Role, User

router = APIRouter(prefix="/api/site/admin", tags=["admin"])

# Кто становится администратором автоматически при входе: список
# telegram-id через запятую в переменной MEBEL_ADMIN_TG.
#
# ПОЧЕМУ ТАК, А НЕ «ПЕРВЫЙ ЗАРЕГИСТРИРОВАВШИЙСЯ». Первым может зайти
# кто угодно — достаточно узнать адрес раньше владельца. И почему не
# руками в базе: тогда после переустановки сервера владелец снова
# остаётся без доступа к собственной площадке.
ADMIN_TG_ENV = "MEBEL_ADMIN_TG"


def admin_tg_ids() -> set[int]:
    raw = os.environ.get(ADMIN_TG_ENV, "")
    out: set[int] = set()
    for chunk in raw.replace(";", ",").split(","):
        chunk = chunk.strip()
        if chunk.isdigit():
            out.add(int(chunk))
    return out


def ensure_owner_role(user: User) -> bool:
    """Владелец площадки получает роль админа при входе.

    Возвращает True, если роль изменилась (вызывающий сделает commit).
    """
    if user.tg_id in admin_tg_ids() and user.role != Role.admin:
        user.role = Role.admin
        user.wants_role = None
        return True
    return False


def require_admin(
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> User:
    """Пропустить только администратора площадки."""
    if user_id is None:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    user = session.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    if user.role != Role.admin:
        raise HTTPException(status_code=403, detail="Только для админа")
    return user


# ---------------------------------------------------------------
# Люди
# ---------------------------------------------------------------

class PersonOut(BaseModel):
    """Человек глазами администратора.

    Здесь видно то, чего не видит никто другой: телефон, telegram,
    заявку на роль и состояние модерации. Это рабочий стол владельца, а
    не витрина.
    """

    id: int
    tg_id: int
    tg_username: str | None = None
    name: str = ""
    photo_url: str | None = None
    role: str
    wants_role: str | None = None
    city: str | None = None
    is_active: bool = True
    is_demo: bool = False

    # Профиль исполнителя, если он есть
    profile_id: int | None = None
    shop_name: str | None = None
    specialization: str | None = None
    is_approved: bool | None = None
    accepts_orders: bool | None = None
    portfolio: int = 0
    rating: float = 0
    orders: int = 0


# Служебный диапазон telegram-id демонстрационных исполнителей
# (см. tools/seed_demo.py). Настоящий Telegram таких не выдаёт
DEMO_TG_BASE = 900_000_001


def _person(user: User, profile: PerformerProfile | None) -> PersonOut:
    shots = len(profile.portfolio or []) if profile else 0
    return PersonOut(
        id=user.id, tg_id=user.tg_id, tg_username=user.tg_username,
        name=user.full_name or "", photo_url=user.photo_url,
        role=user.role.value,
        wants_role=user.wants_role.value if user.wants_role else None,
        city=user.city, is_active=bool(user.is_active),
        is_demo=bool(user.tg_id and user.tg_id >= DEMO_TG_BASE),
        profile_id=profile.id if profile else None,
        shop_name=profile.shop_name if profile else None,
        specialization=profile.specialization if profile else None,
        is_approved=bool(profile.is_approved) if profile else None,
        accepts_orders=bool(profile.accepts_orders) if profile else None,
        portfolio=shots,
        rating=float(profile.rating or 0) if profile else 0,
        orders=profile.orders_done if profile else 0,
    )


@router.get("/people", response_model=list[PersonOut])
def people(
    q: str = "",
    role: str = "",
    pending: bool = False,
    _: User = Depends(require_admin),
    session: Session = Depends(get_session),
) -> list[PersonOut]:
    """Люди площадки.

    `pending=true` — только те, кем надо заняться: подали заявку на роль
    или ждут одобрения профиля. С этого экрана начинается рабочий день
    владельца, и он не должен искать таких глазами в общем списке.
    """
    query = select(User).order_by(User.id.desc()).limit(300)
    if role in ("client", "master", "factory", "admin"):
        query = query.where(User.role == Role(role))
    if q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.where(or_(
            func.lower(User.full_name).like(like),
            func.lower(func.coalesce(User.tg_username, "")).like(like),
        ))

    users = session.execute(query).scalars().all()
    profiles = {
        p.user_id: p for p in session.execute(
            select(PerformerProfile)).scalars().all()
    }

    out = [_person(u, profiles.get(u.id)) for u in users]
    if pending:
        out = [
            p for p in out
            if p.wants_role
            or (p.profile_id is not None and p.is_approved is False)
        ]
    return out


class RoleIn(BaseModel):
    role: str


@router.put("/people/{user_id}/role", response_model=PersonOut)
def set_role(
    user_id: int,
    body: RoleIn,
    admin: User = Depends(require_admin),
    session: Session = Depends(get_session),
) -> PersonOut:
    """Выдать роль. Заявка при этом гасится — вопрос решён."""
    if body.role not in ("client", "master", "factory", "admin"):
        raise HTTPException(status_code=422, detail="Неизвестная роль")

    user = session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Человек не найден")

    # ⚠️ Себя понижать нельзя. Иначе один неверный клик оставляет
    # площадку вообще без администратора, и вернуть доступ можно только
    # через SQL на сервере
    if user.id == admin.id and body.role != Role.admin.value:
        raise HTTPException(
            status_code=422,
            detail="Нельзя снять админа с самого себя: "
                   "площадка останется без владельца")

    user.role = Role(body.role)
    user.wants_role = None

    profile = session.execute(
        select(PerformerProfile).where(PerformerProfile.user_id == user.id)
    ).scalar_one_or_none()

    # Стал исполнителем — заводим профиль сразу, чтобы человеку было
    # куда грузить работы. НЕ одобренным: сначала он его заполнит
    if user.role in (Role.master, Role.factory) and profile is None:
        profile = PerformerProfile(
            user_id=user.id, shop_name=user.full_name or "",
            region=user.region, city=user.city, district=user.district,
            portfolio=[],
        )
        session.add(profile)

    # Перестал быть исполнителем — снимаем с витрины. Профиль и работы
    # НЕ удаляем: человек может вернуться, а стирать чужой труд нельзя
    if user.role not in (Role.master, Role.factory) and profile is not None:
        profile.is_approved = False

    session.commit()
    session.refresh(user)
    if profile is not None:
        session.refresh(profile)
    return _person(user, profile)


class ApproveIn(BaseModel):
    approved: bool


@router.put("/people/{user_id}/approve", response_model=PersonOut)
def approve(
    user_id: int,
    body: ApproveIn,
    _: User = Depends(require_admin),
    session: Session = Depends(get_session),
) -> PersonOut:
    """Пустить профиль на витрину или снять с неё."""
    user = session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Человек не найден")

    profile = session.execute(
        select(PerformerProfile).where(PerformerProfile.user_id == user.id)
    ).scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Профиля нет")
    if body.approved and user.role not in (Role.master, Role.factory):
        raise HTTPException(
            status_code=422,
            detail="Сначала выдайте роль мастера или производителя")

    profile.is_approved = body.approved
    session.commit()
    session.refresh(profile)
    return _person(user, profile)


class ActiveIn(BaseModel):
    active: bool


@router.put("/people/{user_id}/active", response_model=PersonOut)
def set_active(
    user_id: int,
    body: ActiveIn,
    admin: User = Depends(require_admin),
    session: Session = Depends(get_session),
) -> PersonOut:
    """Заблокировать или вернуть человека.

    Блокировка, а НЕ удаление: за человеком стоят его проекты,
    переписка и заказы. Удалить его — значит оборвать чужие сделки и
    стереть доказательства в возможном споре.
    """
    if user_id == admin.id:
        raise HTTPException(
            status_code=422, detail="Себя блокировать нельзя")

    user = session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Человек не найден")

    user.is_active = body.active
    profile = session.execute(
        select(PerformerProfile).where(PerformerProfile.user_id == user.id)
    ).scalar_one_or_none()
    # Заблокированный уходит с витрины сразу: клиент не должен писать
    # тому, кто уже не работает
    if not body.active and profile is not None:
        profile.is_approved = False

    session.commit()
    session.refresh(user)
    return _person(user, profile)


class StatsOut(BaseModel):
    users: int
    clients: int
    masters: int
    factories: int
    admins: int
    approved: int
    pending: int
    blocked: int
    messages: int


@router.get("/stats", response_model=StatsOut)
def stats(
    _: User = Depends(require_admin),
    session: Session = Depends(get_session),
) -> StatsOut:
    """Сводка одной строкой: сколько кого и сколько ждёт решения."""
    def count(*where) -> int:
        q = select(func.count()).select_from(User)
        for w in where:
            q = q.where(w)
        return int(session.execute(q).scalar_one())

    profiles = session.execute(select(PerformerProfile)).scalars().all()
    users = session.execute(select(User)).scalars().all()
    by_user = {u.id: u for u in users}

    approved = sum(1 for p in profiles if p.is_approved)
    waiting = sum(
        1 for p in profiles
        if not p.is_approved
        and by_user.get(p.user_id)
        and by_user[p.user_id].role in (Role.master, Role.factory)
    )
    waiting += sum(1 for u in users if u.wants_role)

    return StatsOut(
        users=len(users),
        clients=count(User.role == Role.client),
        masters=count(User.role == Role.master),
        factories=count(User.role == Role.factory),
        admins=count(User.role == Role.admin),
        approved=approved,
        pending=waiting,
        blocked=count(User.is_active.is_(False)),
        messages=int(session.execute(
            select(func.count()).select_from(ChatMessage)).scalar_one()),
    )
