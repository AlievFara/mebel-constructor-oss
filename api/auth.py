"""Вход через Telegram + токены доступа.

ПОЧЕМУ TELEGRAM, А НЕ SMS (решение автор проекта): бесплатно, номер уже
подтверждён самим Telegram, и в Узбекистане им пользуются все. Своих
паролей мы не храним вообще — значит при утечке базы терять нечего.

КАК TELEGRAM ДОКАЗЫВАЕТ, ЧТО ЭТО ОН. Виджет входа отдаёт данные
пользователя и подпись `hash`. Подпись — HMAC-SHA256 от строки данных,
где КЛЮЧ это SHA256 от токена бота. Токен знают только Telegram и мы,
поэтому подделать подпись со стороны нельзя.

⚠️ ПРОВЕРЯТЬ ПОДПИСЬ ОБЯЗАТЕЛЬНО. Без неё любой человек отправил бы нам
`{"id": 777, "first_name": "Админ"}` и вошёл кем угодно. Именно так
ломают сайты с «входом через Telegram», сделанным на доверии.
"""

import hashlib
import hmac
import json
import os
import time
from base64 import urlsafe_b64decode, urlsafe_b64encode

from fastapi import Header, HTTPException

# Токен бота от @BotFather. Не задан — вход выключен, а не «пускаем всех»
TOKEN_ENV = "MEBEL_TG_TOKEN"
# Ключ подписи наших собственных токенов сессии
SECRET_ENV = "MEBEL_SECRET"

# Данные виджета живут недолго: старую подпись могли подсмотреть и
# переиграть. Сутки — запас на часовые пояса и медленный интернет
AUTH_MAX_AGE = 86_400
# Сколько живёт наш токен сессии
SESSION_TTL = 30 * 86_400


def bot_token() -> str | None:
    return os.environ.get(TOKEN_ENV) or None


def _secret() -> bytes:
    """Ключ для наших токенов.

    Если `MEBEL_SECRET` не задан, берём токен бота — он тоже секрет и
    уже есть на сервере. Совсем без секрета подписывать нельзя.
    """
    value = os.environ.get(SECRET_ENV) or bot_token()
    if not value:
        raise HTTPException(
            status_code=503,
            detail="Вход не настроен: нет MEBEL_TG_TOKEN")
    return value.encode()


def verify_telegram(data: dict) -> dict:
    """Проверить подпись Telegram и вернуть данные пользователя.

    Алгоритм из документации Telegram Login Widget:
      1. убрать `hash` из данных;
      2. остальные поля отсортировать и склеить как `ключ=значение`
         через перевод строки;
      3. HMAC-SHA256 этой строки с ключом SHA256(токен бота);
      4. сравнить с присланным `hash`.
    """
    token = bot_token()
    if not token:
        raise HTTPException(
            status_code=503,
            detail="Вход через Telegram не настроен: нет токена бота")

    given = data.get("hash")
    if not given:
        raise HTTPException(status_code=400, detail="Нет подписи Telegram")

    pairs = sorted(
        f"{k}={v}" for k, v in data.items() if k != "hash" and v is not None
    )
    check_string = "\n".join(pairs)
    secret_key = hashlib.sha256(token.encode()).digest()
    expected = hmac.new(
        secret_key, check_string.encode(), hashlib.sha256).hexdigest()

    # compare_digest, а не ==: обычное сравнение строк выходит из цикла
    # на первом различии, и по времени ответа подпись можно подобрать
    if not hmac.compare_digest(expected, str(given)):
        raise HTTPException(status_code=401, detail="Подпись Telegram неверна")

    try:
        auth_date = int(data.get("auth_date", 0))
    except (TypeError, ValueError):
        auth_date = 0
    if not auth_date or time.time() - auth_date > AUTH_MAX_AGE:
        raise HTTPException(
            status_code=401, detail="Данные входа устарели, войдите снова")

    return data


# --- Свои токены сессии ---
# Формат простой и без зависимостей: base64(json).base64(подпись).
# Полноценный JWT здесь не нужен — токен читаем только мы сами, а
# лишняя библиотека это лишний повод для обновлений безопасности.

def issue_token(user_id: int, role: str) -> str:
    payload = {
        "uid": user_id, "role": role,
        "exp": int(time.time()) + SESSION_TTL,
    }
    body = urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()).rstrip(b"=")
    sign = hmac.new(_secret(), body, hashlib.sha256).digest()
    return f"{body.decode()}.{urlsafe_b64encode(sign).rstrip(b'=').decode()}"


def _unpad(value: str) -> bytes:
    return urlsafe_b64decode(value + "=" * (-len(value) % 4))


def read_token(token: str) -> dict | None:
    """Разобрать токен. Подпись не сошлась или срок вышел — None."""
    try:
        body, sign = token.split(".", 1)
        expected = hmac.new(_secret(), body.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _unpad(sign)):
            return None
        payload = json.loads(_unpad(body))
    except Exception:      # noqa: BLE001 — битый токен = не пускаем
        return None
    if payload.get("exp", 0) < time.time():
        return None
    return payload


def current_user_id(
    authorization: str | None = Header(default=None),
) -> int | None:
    """Кто пришёл. Без токена — None (гость, но не ошибка).

    Гость обязан работать: конструктор бесплатный и без регистрации.
    Отказ нужен только там, где без пользователя нельзя, — тогда
    эндпоинт проверяет результат сам.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    payload = read_token(authorization[7:].strip())
    return payload.get("uid") if payload else None
