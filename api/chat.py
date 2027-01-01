"""Живой чат площадки: клиент ↔ мастер.

ЗАЧЕМ ОН ВООБЩЕ. Пока переписка идёт внутри площадки, площадка видит
сделку: что обещали, какие размеры согласовали, когда сдвинули срок.
Это и защита от обхода (ушли в телефон — комиссии нет), и единственное
доказательство в споре. Поэтому чат — не украшение главной, а часть
денежного контура.

ПОЧЕМУ ОПРОС, А НЕ WEBSOCKET. Сайт стоит за домашним сервером и
обратным прокси; вебсокет через них рвётся и требует отдельной
настройки на каждом узле. Опрос раз в три секунды даёт ощущение
живого чата, работает через любой прокси и переживает разрыв сети:
следующий запрос просто догонит пропущенное. Появится нагрузка, при
которой это станет дорого, — переедем на вебсокет, разметка и API
останутся теми же.

ДУБЛЬ В TELEGRAM. Мастер живёт не на сайте, а в телефоне. Если ему
написали, а он не открывал вкладку, сообщение придёт ему в Telegram —
иначе клиент прождёт сутки и уйдёт к тому, кто ответил.
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from api.auth import current_user_id
from core.brand import BRAND
from db.deps import get_session
from db.models import ChatMessage, ChatThread, User

log = logging.getLogger("mebel.chat")

router = APIRouter(prefix="/api/site/chat", tags=["chat"])

# Длиннее сообщения в чате не бывает: это переписка, а не документация.
# Ограничение заодно закрывает попытку залить в базу мегабайт текста
MAX_TEXT = 4000


def _require_user(user_id: int | None) -> int:
    """Гостей в чат не пускаем.

    ПОЧЕМУ. Анонимное сообщение бесполезно обеим сторонам: мастер не
    знает, кому отвечать, а клиент не увидит ответа, закрыв вкладку.
    Плюс без входа чат мгновенно забьют спамом.
    """
    if user_id is None:
        raise HTTPException(status_code=401, detail="Нужен вход в кабинет")
    return user_id


def _pair(a: int, b: int) -> tuple[int, int]:
    """Упорядоченная пара: диалог один, кто бы ни написал первым."""
    return (a, b) if a < b else (b, a)


class MessageOut(BaseModel):
    id: int
    thread_id: int
    author_id: int
    text: str
    created_at: datetime
    mine: bool = False


class ThreadOut(BaseModel):
    id: int
    peer_id: int
    peer_name: str
    peer_photo: str | None = None
    last_text: str = ""
    last_at: datetime | None = None
    unread: int = 0


class OpenIn(BaseModel):
    peer_id: int          # id ПОЛЬЗОВАТЕЛЯ собеседника, не профиля


class SendIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT)


def _peer_id(thread: ChatThread, me: int) -> int:
    return thread.user_hi if thread.user_lo == me else thread.user_lo


def _thread_or_403(
    session: Session, thread_id: int, me: int,
) -> ChatThread:
    """Достать диалог и убедиться, что он МОЙ.

    ⚠️ Без этой проверки любой вошедший читал бы чужую переписку,
    подставив соседний id. Ровно так утекают сделки конкурентам.
    """
    thread = session.get(ChatThread, thread_id)
    if thread is None or me not in (thread.user_lo, thread.user_hi):
        raise HTTPException(status_code=404, detail="Диалог не найден")
    return thread


@router.get("/threads", response_model=list[ThreadOut])
def threads(
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> list[ThreadOut]:
    """Мои диалоги — свежие сверху."""
    me = _require_user(user_id)
    rows = session.execute(
        select(ChatThread)
        .where(or_(ChatThread.user_lo == me, ChatThread.user_hi == me))
        .order_by(ChatThread.last_at.desc())
        .limit(50)
    ).scalars().all()

    out: list[ThreadOut] = []
    for th in rows:
        peer = session.get(User, _peer_id(th, me))
        last = session.execute(
            select(ChatMessage)
            .where(ChatMessage.thread_id == th.id)
            .order_by(ChatMessage.id.desc())
            .limit(1)
        ).scalar_one_or_none()
        unread = session.execute(
            select(ChatMessage)
            .where(
                ChatMessage.thread_id == th.id,
                ChatMessage.author_id != me,
                ChatMessage.read_at.is_(None),
            )
        ).scalars().all()
        out.append(ThreadOut(
            id=th.id, peer_id=peer.id if peer else 0,
            peer_name=(peer.full_name if peer else "—") or "—",
            peer_photo=peer.photo_url if peer else None,
            last_text=(last.text[:120] if last else ""),
            last_at=last.created_at if last else th.last_at,
            unread=len(unread),
        ))
    return out


@router.post("/threads", response_model=ThreadOut)
def open_thread(
    body: OpenIn,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> ThreadOut:
    """Открыть диалог с человеком — или вернуть уже существующий."""
    me = _require_user(user_id)
    if body.peer_id == me:
        raise HTTPException(status_code=422, detail="Себе писать незачем")

    peer = session.get(User, body.peer_id)
    if peer is None or not peer.is_active:
        raise HTTPException(status_code=404, detail="Человек не найден")

    lo, hi = _pair(me, body.peer_id)
    thread = session.execute(
        select(ChatThread).where(
            ChatThread.user_lo == lo, ChatThread.user_hi == hi)
    ).scalar_one_or_none()

    if thread is None:
        thread = ChatThread(user_lo=lo, user_hi=hi)
        session.add(thread)
        session.commit()
        session.refresh(thread)

    return ThreadOut(
        id=thread.id, peer_id=peer.id, peer_name=peer.full_name or "—",
        peer_photo=peer.photo_url, last_at=thread.last_at,
    )


@router.get("/threads/{thread_id}/messages", response_model=list[MessageOut])
def messages(
    thread_id: int,
    after: int = 0,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> list[MessageOut]:
    """Сообщения диалога.

    `after` — id последнего, что у клиента уже есть. Опрос раз в три
    секунды тянет только НОВОЕ, а не всю переписку заново: иначе на
    длинном диалоге сайт начнёт качать мегабайты по кругу.
    """
    me = _require_user(user_id)
    _thread_or_403(session, thread_id, me)

    rows = session.execute(
        select(ChatMessage)
        .where(ChatMessage.thread_id == thread_id, ChatMessage.id > after)
        .order_by(ChatMessage.id.asc())
        .limit(200)
    ).scalars().all()

    # Прочитано: собеседник открыл ветку и увидел написанное
    now = datetime.now(timezone.utc)
    touched = False
    for m in rows:
        if m.author_id != me and m.read_at is None:
            m.read_at = now
            touched = True
    if touched:
        session.commit()

    return [
        MessageOut(
            id=m.id, thread_id=m.thread_id, author_id=m.author_id,
            text=m.text, created_at=m.created_at, mine=(m.author_id == me),
        )
        for m in rows
    ]


@router.post("/threads/{thread_id}/messages", response_model=MessageOut)
def send(
    thread_id: int,
    body: SendIn,
    user_id: int | None = Depends(current_user_id),
    session: Session = Depends(get_session),
) -> MessageOut:
    """Написать в диалог."""
    me = _require_user(user_id)
    thread = _thread_or_403(session, thread_id, me)

    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Пустое сообщение")

    msg = ChatMessage(thread_id=thread.id, author_id=me, text=text[:MAX_TEXT])
    session.add(msg)
    thread.last_at = datetime.now(timezone.utc)
    session.commit()
    session.refresh(msg)

    _notify(session, thread, me, text)

    return MessageOut(
        id=msg.id, thread_id=msg.thread_id, author_id=msg.author_id,
        text=msg.text, created_at=msg.created_at, mine=True,
    )


def _notify(
    session: Session, thread: ChatThread, author_id: int, text: str,
) -> None:
    """Дублировать сообщение собеседнику в Telegram.

    Мастер сидит в телефоне, а не на нашей вкладке. Не написать ему —
    значит подарить клиента тому, кто ответил через минуту.
    Молча глотаем любую ошибку: чат обязан работать, даже когда бот
    не настроен или Telegram недоступен.
    """
    try:
        from api.tgbot import send_message

        peer = session.get(User, _peer_id(thread, author_id))
        author = session.get(User, author_id)
        if peer is None or not peer.tg_id:
            return
        who = (author.full_name if author else "") or "Клиент"
        cut = text if len(text) <= 300 else text[:300] + "…"
        send_message(
            peer.tg_id,
            f"💬 <b>{who}</b> пишет вам на {BRAND}:\n\n{cut}",
        )
    except Exception as e:      # noqa: BLE001
        log.warning("уведомление в Telegram не ушло: %s", e)
