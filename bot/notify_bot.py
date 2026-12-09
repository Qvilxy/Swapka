import asyncio
import logging
import json
import os
import re
import html
import random

import httpx
from aiohttp import web
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import Application, CommandHandler, MessageHandler, ContextTypes, filters
from telegram.error import InvalidToken

# ============================================================
# КОНФИГ
# ============================================================

BOT_USERNAME = "swapka_bot"
API_BASE = "http://localhost:5172"
HOOK_PORT = 8099

MINI_APP_BASE = ""
TUNNEL_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tunnel_url.txt')

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S"
)
log = logging.getLogger("notify")

app: Application | None = None


# ============================================================
# ЗАГРУЗКА ТОКЕНА БОТА (из переменной окружения или bot/.env)
# ============================================================

def _load_token():
    # Сначала переменная окружения
    env_val = os.environ.get("SWAPKA_BOT_TOKEN", "").strip()
    if env_val:
        return env_val
    # Затем файл bot/.env
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
    if os.path.exists(env_path):
        with open(env_path, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if line.startswith('SWAPKA_BOT_TOKEN='):
                    return line.split('=', 1)[1].strip()
    return ""


BOT_TOKEN = _load_token()


# ============================================================
# URL ТУННЕЛЯ
# ============================================================

def detect_tunnel_url():
    global MINI_APP_BASE
    try:
        if os.path.exists(TUNNEL_FILE):
            with open(TUNNEL_FILE, 'r', encoding='utf-8-sig') as f:
                content = f.read().strip()
                match = re.search(r'https://[a-zA-Z0-9\-]+\.trycloudflare\.com', content)
                if match:
                    url = match.group(0)
                    if MINI_APP_BASE != url:
                        MINI_APP_BASE = url
                        log.info("Tunnel URL: %s", MINI_APP_BASE)
                    return True
    except Exception as e:
        log.warning("detect_tunnel_url: %s", e)
    return False


def mini_app_link(start_param: str = "") -> str:
    """
    Прямая ссылка на Main Mini App бота.
    Формат t.me/bot?startapp=... (БЕЗ /app — именованного приложения нет).
    mode=fullscreen — полный экран без навбара.
    Открывается на всю высоту по умолчанию.
    """
    base = f"https://t.me/{BOT_USERNAME}"
    params = []
    if start_param:
        params.append(f"startapp={start_param}")
    params.append("mode=fullscreen")
    return f"{base}?{'&'.join(params)}"


def chat_button(chat_id: int) -> InlineKeyboardButton:
    """
    Кнопка перехода в чат.
    Если Main Mini App настроен — url=t.me/bot/app (fullscreen).
    Иначе — web_app с прямым URL (тоже fullscreen через requestFullscreen).
    """
    if MINI_APP_BASE:
        # web_app гарантирует открытие приложения даже без Main Mini App
        return InlineKeyboardButton(
            "💬 Перейти в чат",
            web_app=WebAppInfo(url=f"{MINI_APP_BASE}/?chat={chat_id}")
        )
    return InlineKeyboardButton("💬 Перейти в чат", url=mini_app_link(f"chat_{chat_id}"))


# ============================================================
# ДАННЫЕ ИЗ API
# ============================================================

async def fetch_chat_meta(chat_id: int) -> dict:
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(f"{API_BASE}/api/chats/{chat_id}/meta")
            if r.status_code == 200:
                d = r.json()
                return {
                    "adTitle": d.get("adTitle") or "объявление",
                    "adId": d.get("adId") or 0,
                    "buyerId": d.get("buyerId"),
                    "sellerId": d.get("sellerId"),
                }
            log.warning("meta HTTP %s for chat %s", r.status_code, chat_id)
    except Exception as e:
        log.warning("fetch_chat_meta: %s", e)
    return {"adTitle": "объявление", "adId": 0, "buyerId": None, "sellerId": None}


async def fetch_user(user_id: int) -> dict:
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(f"{API_BASE}/api/users/{user_id}")
            if r.status_code == 200:
                return r.json()
    except Exception as e:
        log.warning("fetch_user: %s", e)
    return {}


# ============================================================
# УВЕДОМЛЕНИЕ О СООБЩЕНИИ (без текста сообщения)
# ============================================================

async def send_notification(recipient_tg_id: int, sender_name: str, sender_id: int,
                            ad_title: str, ad_id: int, chat_id: int):
    if app is None:
        return

    safe_sender = html.escape(sender_name)
    safe_ad = html.escape(ad_title)

    # Гиперссылки открывают Mini App в полный экран
    profile_url = mini_app_link(f"profile_{sender_id}")
    ad_url = mini_app_link(f"ad_{ad_id}")

    text = (
        f'<a href="{profile_url}">{safe_sender}</a> отправил вам сообщение '
        f'по объявлению <a href="{ad_url}">«{safe_ad}»</a>'
    )

    keyboard = InlineKeyboardMarkup([[chat_button(chat_id)]])

    try:
        await app.bot.send_message(
            chat_id=recipient_tg_id,
            text=text,
            parse_mode="HTML",
            reply_markup=keyboard,
            disable_web_page_preview=True,
        )
        log.info("✅ Notification sent to %s (chat %s)", recipient_tg_id, chat_id)
    except Exception as e:
        log.error("❌ send_message failed: %s", e)


# ============================================================
# ПРИВЕТСТВИЕ
# ============================================================

GREETINGS = [
    "Тут вещи ищут новых хозяев 🔄",
    "Ты сокровище 💎",
    "Продавай, находи 🔥",
    "Это барахолка 🍐",
]

WELCOME_TEXT = """<b>🔥 SWAPKA — лучшее прило</b>

Тут твои вещи находят новых владельцев, а ты находишь то, что искал.

<b>Что умею:</b>
📦 Показывать объявления рядом
💬 Соединять тебя с продавцом в чате
🔔 Присылать сюда уведомление, когда тебе написали
⭐ Собирать отзывы и рейтинг

<i>Привязка аккаунта произойдёт автоматически — просто открой приложение.</i>
"""


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    tg_chat_id = update.effective_chat.id
    tg_user_id = update.effective_user.id
    first_name = update.effective_user.first_name or "друг"

    args = context.args
    if args and args[0].isdigit():
        await do_link(int(args[0]), tg_chat_id, update)
        return

    # Приветствие
    greeting = random.choice(GREETINGS)
    safe_name = html.escape(first_name)

    text = f"Йоу, <b>{safe_name}</b>! {greeting}\n\n{WELCOME_TEXT}"

    # Кнопка открытия приложения
    if MINI_APP_BASE:
        btn = InlineKeyboardButton("🚀 Открыть Swapka", web_app=WebAppInfo(url=MINI_APP_BASE))
    else:
        btn = InlineKeyboardButton("🚀 Открыть Swapka", url=mini_app_link())

    keyboard = InlineKeyboardMarkup([[btn]])

    await update.message.reply_text(
        text,
        parse_mode="HTML",
        reply_markup=keyboard,
        disable_web_page_preview=True
    )

    # Тихая привязка
    await try_silent_link(tg_user_id, tg_chat_id)


async def try_silent_link(swapka_id: int, tg_chat_id: int):
    """Пробуем привязать без сообщений пользователю."""
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.post(
                f"{API_BASE}/api/users/link-telegram",
                params={"userId": swapka_id, "telegramChatId": tg_chat_id}
            )
            if r.status_code == 200:
                log.info("Silent link OK: %s → %s", swapka_id, tg_chat_id)
    except Exception as e:
        log.warning("try_silent_link: %s", e)


async def do_link(swapka_id: int, tg_chat_id: int, update: Update):
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.post(
                f"{API_BASE}/api/users/link-telegram",
                params={"userId": swapka_id, "telegramChatId": tg_chat_id}
            )
            if r.status_code == 200:
                await update.message.reply_text(
                    "✅ <b>Готово!</b>\n\nТеперь уведомления о новых сообщениях будут приходить прямо сюда 🔔",
                    parse_mode="HTML"
                )
                log.info("Linked %s → %s", swapka_id, tg_chat_id)
                return
    except Exception as e:
        log.error("do_link: %s", e)

    await update.message.reply_text("❌ Не удалось привязать аккаунт. Попробуй позже.")


async def handle_web_app_data(update: Update, context: ContextTypes.DEFAULT_TYPE):
    if not update.message or not update.message.web_app_data:
        return
    try:
        data = json.loads(update.message.web_app_data.data)
        swapka_id = int(data.get("swapkaId", 0))
        if swapka_id > 0:
            await do_link(swapka_id, update.effective_chat.id, update)
    except Exception as e:
        log.error("web_app_data: %s", e)


# ============================================================
# ХУК ОТ СЕРВЕРА
# ============================================================

async def process_notification(chat_id: int, sender_id: int):
    log.info("Hook: chat=%s sender=%s", chat_id, sender_id)

    meta = await fetch_chat_meta(chat_id)
    buyer_id = meta.get("buyerId")
    seller_id = meta.get("sellerId")

    if buyer_id is None or seller_id is None:
        log.warning("No participants for chat %s", chat_id)
        return

    buyer_id = int(buyer_id)
    seller_id = int(seller_id)

    recipient_id = seller_id if sender_id == buyer_id else buyer_id
    recipient = await fetch_user(recipient_id)
    tg_id = recipient.get("telegramChatId")

    if not tg_id:
        log.warning("Recipient %s not linked", recipient_id)
        return

    sender = await fetch_user(sender_id)
    sender_name = sender.get("name") or f"Пользователь {sender_id}"

    await send_notification(
        recipient_tg_id=int(tg_id),
        sender_name=sender_name,
        sender_id=sender_id,
        ad_title=meta.get("adTitle", "объявление"),
        ad_id=meta.get("adId", 0),
        chat_id=chat_id
    )


async def hook_handler(request):
    try:
        data = await request.json()
        chat_id = int(data.get("chatId", 0))
        sender_id = int(data.get("senderId", 0))
        if chat_id and sender_id:
            asyncio.create_task(process_notification(chat_id, sender_id))
        return web.json_response({"ok": True})
    except Exception as e:
        log.error("hook_handler: %s", e)
        return web.json_response({"ok": False}, status=400)


async def health_handler(request):
    return web.json_response({
        "ok": True,
        "tunnel": MINI_APP_BASE,
        "bot_running": app is not None
    })


# ============================================================
# MAIN
# ============================================================

async def main():
    global app, MINI_APP_BASE

    if not BOT_TOKEN:
        log.critical("BOT TOKEN не найден! Создай bot/.env со строкой SWAPKA_BOT_TOKEN=...")
        return

    log.info("Waiting for tunnel URL...")
    for _ in range(20):
        if detect_tunnel_url():
            break
        await asyncio.sleep(2)

    if not MINI_APP_BASE:
        log.warning("Tunnel URL not found!")

    try:
        app = Application.builder().token(BOT_TOKEN).build()
        app.add_handler(CommandHandler("start", start))
        app.add_handler(MessageHandler(filters.StatusUpdate.WEB_APP_DATA, handle_web_app_data))
        await app.initialize()
        await app.start()
        await app.updater.start_polling(drop_pending_updates=True)
        log.info("Telegram bot started")
    except InvalidToken:
        log.critical("INVALID BOT TOKEN")
        return
    except Exception as e:
        log.critical("Bot start failed: %s", e)
        return

    web_app = web.Application()
    web_app.router.add_post('/notify', hook_handler)
    web_app.router.add_get('/health', health_handler)

    runner = web.AppRunner(web_app)
    await runner.setup()
    site = web.TCPSite(runner, '127.0.0.1', HOOK_PORT)
    await site.start()
    log.info("Hook server on http://127.0.0.1:%s/notify", HOOK_PORT)

    async def watcher():
        while True:
            await asyncio.sleep(60)
            detect_tunnel_url()

    asyncio.create_task(watcher())

    try:
        while True:
            await asyncio.sleep(3600)
    except (KeyboardInterrupt, asyncio.CancelledError):
        log.info("Shutting down...")
        await runner.cleanup()
        if app:
            await app.updater.stop()
            await app.stop()
            await app.shutdown()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass