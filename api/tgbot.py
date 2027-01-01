"""Слушатель бота: подтверждает вход и здоровается с людьми.

ПОЧЕМУ ОПРОС (long polling), А НЕ ВЕБХУК. Вебхук требует публичного
HTTPS-адреса — у домашнего сервера его пока нет. Опрос работает из любой
сети, в том числе из локальной, и ничего не нужно открывать наружу.
Когда появится домен, вебхук добавится рядом, этот код не помешает.

⚠️ ОДИН ПОТРЕБИТЕЛЬ НА БОТА. Telegram отдаёт обновления только одному
слушателю: два процесса с `getUpdates` начнут отбирать сообщения друг у
друга. Поэтому uvicorn запускается ОДНИМ рабочим процессом (см.
Dockerfile), а поток здесь — единственный.

БЕЗ ЛИШНИХ ЗАВИСИМОСТЕЙ. Запросы к Telegram идут через стандартный
urllib в отдельном потоке: тянуть в контейнер ещё одну библиотеку ради
трёх обращений незачем.
"""

import json
import logging
import os
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

from core.brand import BRAND

log = logging.getLogger("tgbot")

API = "https://api.telegram.org/bot{token}/{method}"
# Длинный опрос: держим соединение 25 секунд. Меньше — лишние запросы,
# больше — Telegram сам оборвёт
POLL_TIMEOUT = 25
# Сколько живёт код входа
TICKET_TTL = 600


def _call(method: str, payload: dict | None = None, timeout: int = 35) -> dict:
    token = os.environ.get("MEBEL_TG_TOKEN", "")
    if not token:
        return {}
    url = API.format(token=token, method=method)
    data = json.dumps(payload or {}).encode()
    req = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read())


def send_message(chat_id: int, text: str) -> None:
    """Ответить человеку в Telegram. Ошибку глотаем: бот не критичен."""
    try:
        _call("sendMessage", {
            "chat_id": chat_id, "text": text,
            "parse_mode": "HTML", "disable_web_page_preview": True,
        }, timeout=15)
    except Exception as e:      # noqa: BLE001
        log.warning("не отправилось сообщение %s: %s", chat_id, e)


def _greeting(name: str) -> str:
    return (
        f"Здравствуйте, {name}!\n\n"
        f"Это бот площадки <b>{BRAND}</b>.\n"
        "Здесь вы рисуете мебель сами, а делают её мастера.\n\n"
        "Чтобы войти на сайт, нажмите кнопку входа на сайте: он даст "
        "ссылку, которая приведёт сюда с кодом."
    )


def _confirm_login(code: str, tg_user: dict) -> str:
    """Подтвердить билет входа. Возвращает текст ответа человеку."""
    from sqlalchemy import select

    from db.base import session_scope
    from db.models import LoginTicket, Role, User

    with session_scope() as session:
        ticket = session.execute(
            select(LoginTicket).where(LoginTicket.code == code)
        ).scalar_one_or_none()

        if ticket is None:
            return ("Код входа не найден. Откройте сайт и нажмите «Вход» "
                    "заново.")
        if ticket.is_used:
            return "Этот код уже использован. Запросите вход заново."
        age = (datetime.now(timezone.utc) - ticket.created_at).total_seconds()
        if age > TICKET_TTL:
            return "Код устарел. Нажмите «Вход» на сайте заново."

        tg_id = int(tg_user["id"])
        full_name = " ".join(
            x for x in (tg_user.get("first_name"), tg_user.get("last_name"))
            if x
        ) or "Клиент"

        user = session.execute(
            select(User).where(User.tg_id == tg_id)).scalar_one_or_none()
        if user is None:
            # Новый человек — КЛИЕНТ. Мастером становятся заявкой и
            # модерацией: пускать исполнителем без проверки нельзя
            user = User(
                tg_id=tg_id, tg_username=tg_user.get("username"),
                full_name=full_name, role=Role.client,
            )
            session.add(user)
            session.flush()
        else:
            user.full_name = full_name
            user.tg_username = tg_user.get("username") or user.tg_username
            user.last_seen = datetime.now(timezone.utc)

        ticket.tg_id = tg_id
        ticket.user_id = user.id
        ticket.confirmed_at = datetime.now(timezone.utc)

    return (f"Готово, {full_name}! Вы вошли на сайте {BRAND}.\n"
            "Можете вернуться в браузер — страница уже вас узнала.")


def _handle(update: dict) -> None:
    message = update.get("message") or {}
    text = (message.get("text") or "").strip()
    chat = message.get("chat") or {}
    user = message.get("from") or {}
    if not text or not chat.get("id"):
        return

    if text.startswith("/start"):
        parts = text.split(maxsplit=1)
        code = parts[1].strip() if len(parts) > 1 else ""
        if code:
            send_message(chat["id"], _confirm_login(code, user))
        else:
            send_message(chat["id"],
                         _greeting(user.get("first_name") or "друг"))
        return

    if text.startswith("/help"):
        send_message(chat["id"], _greeting(user.get("first_name") or "друг"))
        return

    # На прочие сообщения отвечаем коротко: чат по заказам будет на
    # сайте, а не в боте — так сделка остаётся внутри площадки
    send_message(
        chat["id"],
        "Я нужен только для входа на сайт. Общение по заказу идёт в чате "
        f"на сайте {BRAND} — так сделка защищена.")


def _loop() -> None:
    offset = 0
    log.info("слушатель бота запущен")

    # Снимаем вебхук, если он когда-то был установлен. Пока вебхук
    # висит, Telegram НЕ отдаёт обновления опросом — вход бы не работал,
    # а причина была бы неочевидной
    try:
        _call("deleteWebhook", {"drop_pending_updates": False}, timeout=15)
    except Exception as e:      # noqa: BLE001
        log.warning("не удалось снять вебхук: %s", e)

    while True:
        try:
            data = _call("getUpdates", {
                "offset": offset, "timeout": POLL_TIMEOUT,
                # Нам нужны только сообщения: остальное не читаем, чтобы
                # не тащить лишний трафик
                "allowed_updates": ["message"],
            })
            for update in data.get("result", []):
                offset = max(offset, int(update["update_id"]) + 1)
                try:
                    _handle(update)
                except Exception as e:      # noqa: BLE001
                    log.warning("ошибка обработки обновления: %s", e)
        except urllib.error.HTTPError as e:
            if e.code == 409:
                # 409 = обновления забирает КТО-ТО ЕЩЁ: другой контейнер,
                # локальный запуск на другой машине или вебхук. Пишем
                # понятным текстом, иначе на это можно смотреть часами
                log.warning(
                    "Telegram отдаёт обновления другому слушателю (409). "
                    "Проверьте: не запущен ли второй экземпляр сайта или "
                    "бот локально на другой машине.")
            else:
                log.warning("Telegram ответил ошибкой %s", e.code)
            time.sleep(5)
        except urllib.error.URLError as e:
            # Сеть мигнула или Telegram недоступен — подождём и снова.
            # Падать нельзя: без слушателя перестанет работать вход
            log.warning("сеть недоступна: %s", e)
            time.sleep(5)
        except Exception as e:      # noqa: BLE001
            log.warning("слушатель бота: %s", e)
            time.sleep(5)


def start_listener() -> None:
    """Запустить слушателя, если задан токен.

    Токена нет — просто ничего не делаем. Сайт и конструктор работают
    без бота, только вход будет недоступен.
    """
    if not os.environ.get("MEBEL_TG_TOKEN"):
        log.info("токен бота не задан — вход через Telegram выключен")
        return
    thread = threading.Thread(target=_loop, name="tg-listener", daemon=True)
    thread.start()
