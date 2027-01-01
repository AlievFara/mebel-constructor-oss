"""Таблицы площадки.

РОЛИ (решение автор проекта — две РАЗНЫЕ роли исполнителей):
  client   — заказчик: рисует мебель, публикует заказ, выбирает мастера;
  master   — частник или гараж: цена и гибкость;
  factory  — производство: сроки, объём, бригада, брендовая страница;
  admin    — владелец площадки.

ПОЧЕМУ МАСТЕР И ПРОИЗВОДИТЕЛЬ РАЗДЕЛЕНЫ, а не один тип с флажком:
клиенту это разные обещания. Кухню под потолок в срок берёт цех, а
переделать один шкаф дешевле у частника. Раз обещания разные — и
рейтинги, и колонки на главной разные.

ГЕОГРАФИЯ ВЕЗДЕ ТРЕМЯ ПОЛЯМИ (область, город, район). Мебель не возят
через полстраны: по этим полям и мастера подбираются, и реклама
показывается. Строками, а не ссылками на таблицу справочника —
справочник живёт на фронте (`web/src/site/geo.ts`) и меняется редко,
а лишний джойн на каждой карточке ни к чему.
"""

from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db.base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Role(str, Enum):
    client = "client"
    master = "master"
    factory = "factory"
    admin = "admin"


class AdScope(str, Enum):
    """Охват рекламы: свой район дешевле, вся область дороже."""

    district = "district"
    city = "city"
    region = "region"


class User(Base):
    """Пользователь площадки.

    ВХОД ЧЕРЕЗ TELEGRAM (решение автор проекта): `tg_id` — то, что выдаёт сам
    Telegram, он же подтверждает номер. Своих паролей мы не храним
    вообще — нечего терять при утечке.
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # id пользователя в Telegram. Уникален и неизменен — это наш логин
    tg_id: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    tg_username: Mapped[str | None] = mapped_column(String(64))
    full_name: Mapped[str] = mapped_column(String(255), default="")
    photo_url: Mapped[str | None] = mapped_column(String(512))
    role: Mapped[Role] = mapped_column(
        SAEnum(Role, name="user_role"), default=Role.client, index=True)
    # Телефон появляется позже: Telegram отдаёт его только по отдельному
    # согласию, а до сделки он и не нужен
    phone: Mapped[str | None] = mapped_column(String(20))
    language: Mapped[str] = mapped_column(String(5), default="ru")

    region: Mapped[str | None] = mapped_column(String(64))
    city: Mapped[str | None] = mapped_column(String(64))
    district: Mapped[str | None] = mapped_column(String(128))

    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    # ЗАЯВКА НА РОЛЬ ИСПОЛНИТЕЛЯ.
    #
    # Человек не может назначить себя мастером сам: за брак отвечает
    # репутация площадки, и пускать кого угодно нельзя. Но и заставлять
    # его звонить владельцу — верный способ потерять мастера. Поэтому
    # он оставляет ЗАЯВКУ, а администратор её подтверждает или
    # отклоняет. Пусто — заявки нет.
    wants_role: Mapped[Role | None] = mapped_column(
        SAEnum(Role, name="user_role"), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now())
    last_seen: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now)

    profile: Mapped["PerformerProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan")


class PerformerProfile(Base):
    """Профиль исполнителя — мастера или производства.

    Рейтинг и число заказов лежат ЗДЕСЬ готовыми числами, а не считаются
    запросом по отзывам. Причина простая: главная страница показывает
    рейтинги в первом экране, и считать их агрегатом на каждый заход —
    это лишняя нагрузка на сервер, который стоит у автор проекта дома.
    Обновляются они при добавлении отзыва.
    """

    __tablename__ = "performer_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)

    shop_name: Mapped[str] = mapped_column(String(255), default="")
    about: Mapped[str] = mapped_column(Text, default="")
    # Специализация: кухни, шкафы, гардеробные — по ней ищет клиент
    specialization: Mapped[str | None] = mapped_column(String(128))

    rating: Mapped[float] = mapped_column(Numeric(4, 2), default=0)
    orders_done: Mapped[int] = mapped_column(Integer, default=0)
    # Бейдж «Топ-мастер»: по концепции даётся за рейтинг выше сотни
    is_top: Mapped[bool] = mapped_column(Boolean, default=False)

    # Мастер проходит модерацию: на площадку нельзя пускать кого угодно,
    # за брак отвечает репутация площадки, а не только его
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False)
    # Не принимает заказы (отпуск, загружен) — выпадает из вилки цен
    accepts_orders: Mapped[bool] = mapped_column(Boolean, default=True)

    # Портфолио: список ссылок на фото работ
    portfolio: Mapped[list] = mapped_column(JSONB, default=list)
    # id профиля расценок из data/catalog.json — связь с ценами
    # конструктора. Так мастер считает по СВОИМ расценкам
    price_profile: Mapped[str | None] = mapped_column(String(64))

    region: Mapped[str | None] = mapped_column(String(64), index=True)
    city: Mapped[str | None] = mapped_column(String(64), index=True)
    district: Mapped[str | None] = mapped_column(String(128))

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now())

    user: Mapped[User] = relationship(back_populates="profile")


class LoginTicket(Base):
    """Одноразовый билет входа через бота.

    ЗАЧЕМ ЭТО ВМЕСТО ВИДЖЕТА TELEGRAM. Официальный виджет входа требует
    ДОМЕН: на `127.0.0.1:8100` Telegram логин просто не отдаёт. Ждать
    домен, чтобы проверить сайт, — потеря времени.

    КАК РАБОТАЕТ: сайт выдаёт случайный код и ссылку
    `t.me/бот?start=КОД`. Человек открывает Telegram, жмёт «Start» —
    бот получает код вместе с ЕГО id от самого Telegram. Дальше сайт
    забирает готовый билет и выдаёт токен сессии.

    ЧЕМ ЭТО НАДЁЖНО: id пользователя приходит не из браузера, а из
    Telegram, подделать его нельзя. Код случайный, живёт 10 минут и
    сгорает после первого использования — подсмотренная ссылка бесполезна.
    """

    __tablename__ = "login_tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Случайный код из ссылки. Он же — то, что ищет бот в «/start КОД»
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    # Заполняется, когда человек нажал «Start» у бота
    tg_id: Mapped[int | None] = mapped_column(Integer)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"))
    # Токен выдан — билет больше не действует
    is_used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now())
    confirmed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True))


class AdBanner(Base):
    """Рекламный баннер мини-каталога на главной.

    ПОКАЗ ПО МЕСТУ. Салон в Юнусабаде платит за свой район, фабрика —
    за весь Ташкент, поставщик плиты — за область. Поэтому охват
    (`scope`) выбирает сам рекламодатель, а подбор идёт каскадом:
    сначала баннеры своего района, потом города, потом области. Так все
    пять слотов заполнятся, даже если в районе куплен один.
    """

    __tablename__ = "ad_banners"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"))

    title: Mapped[str] = mapped_column(String(255))
    price: Mapped[str] = mapped_column(String(64), default="")
    shop: Mapped[str] = mapped_column(String(255), default="")
    image_url: Mapped[str] = mapped_column(String(512), default="")
    url: Mapped[str] = mapped_column(String(512), default="")

    scope: Mapped[AdScope] = mapped_column(
        SAEnum(AdScope, name="ad_scope"), default=AdScope.city, index=True)
    region: Mapped[str | None] = mapped_column(String(64), index=True)
    city: Mapped[str | None] = mapped_column(String(64), index=True)
    district: Mapped[str | None] = mapped_column(String(128), index=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    # До какого числа оплачен показ. Прошло — баннер исчезает сам,
    # без ручной чистки
    shows_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now())


class ChatThread(Base):
    """Диалог двух людей на площадке.

    ЗАЧЕМ ЧАТ ВНУТРИ ПЛОЩАДКИ, А НЕ ТЕЛЕФОН. Это главная защита от
    обхода: пока переписка идёт здесь, площадка видит сделку и может
    разобрать спор — кто что обещал, какие размеры согласовали, когда
    сдвинули срок. Отдай телефон сразу — стороны договорятся мимо, и
    комиссия останется мечтой, а спорить будет не о чем: доказательств
    нет ни у кого.

    ПОЧЕМУ ПАРА ЛЮДЕЙ, А НЕ ЗАКАЗ. Заказов на площадке ещё нет, а
    спросить «возьмётесь за кухню 3200?» клиент хочет уже сегодня.
    Когда заказы появятся, к диалогу добавится ссылка на заказ —
    переписка не потеряется.

    ПАРА ХРАНИТСЯ УПОРЯДОЧЕННО (`user_lo` < `user_hi`) и уникальна.
    Иначе на два клика «Написать» с двух сторон заводится два разных
    диалога, и половина сообщений уезжает в невидимую ветку.
    """

    __tablename__ = "chat_threads"
    __table_args__ = (
        UniqueConstraint("user_lo", "user_hi", name="uq_chat_pair"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_lo: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True)
    user_hi: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now())
    # Время последнего сообщения: по нему список диалогов сортируется
    # без подзапроса к сообщениям
    last_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, index=True)


class ChatMessage(Base):
    """Сообщение в диалоге.

    Сообщения НЕ УДАЛЯЮТСЯ. Переписка — это доказательство в споре:
    «вы обещали фасады в цвет» стоит ровно столько, сколько стоит
    сохранённая строка. Удалять сможет только администратор площадки и
    только с пометкой.
    """

    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    thread_id: Mapped[int] = mapped_column(
        ForeignKey("chat_threads.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True)

    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True)
    # Прочитано собеседником — для счётчика непрочитанных
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
