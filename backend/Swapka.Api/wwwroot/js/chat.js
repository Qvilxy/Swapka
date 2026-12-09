// js/chat.js
let connection = null;
let attachedChatPhotos = [];
let currentChatId = null;
let currentChatPeer = null;
let presenceTimer = null;
let heartbeatTimer = null;
let isChatVisible = false;
let currentChatAd = null;
let editingMessageId = null;
let replyToMessage = null;
let selectedMessageIsMine = false;

// ============================================================
// НАПРАВЛЕНИЕ ЛЕНТЫ
// ============================================================

function ensureFeedDirection() {
    const container = document.getElementById('chatMessages');
    if (!container) return null;
    container.style.flexDirection = 'column';
    container.style.justifyContent = 'flex-start';
    return container;
}

// ============================================================
// ВРЕМЯ
// ============================================================

function toMs(value) {
    if (value === null || value === undefined || value === '') return 0;

    if (typeof value === 'number') {
        if (value > 1e15) return (value - 621355968000000000) / 10000;
        if (value > 1e12) return value;
        if (value > 1e9) return value * 1000;
        return value;
    }

    let s = String(value).trim();
    if (!s) return 0;

    if (!/Z$|[+-]\d{2}:?\d{2}$/.test(s)) {
        s = s.replace(' ', 'T');
        if (!/Z$|[+-]\d{2}:?\d{2}$/.test(s)) s += 'Z';
    }

    const d = new Date(s);
    return isNaN(d.getTime()) ? 0 : d.getTime();
}

function parseServerDate(value) {
    const ms = toMs(value);
    return ms ? new Date(ms) : null;
}

function stableSortByTime(messages) {
    return [...messages]
        .map((m, i) => ({ m, i, t: toMs(m.timestamp), id: Number(m.id) || 0 }))
        .sort((a, b) => a.t - b.t || a.id - b.id || a.i - b.i)
        .map(x => x.m);
}

function pluralRu(n, one, few, many) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
}

function formatLastSeen(lastSeen, isOnline) {
    if (isOnline) return 'В сети';

    const ms = toMs(lastSeen);
    if (!ms) return 'Был(а) недавно';

    const diff = Date.now() - ms;
    if (diff < 60 * 1000) return 'Был(а) только что';

    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `Был(а) ${minutes} ${pluralRu(minutes, 'минуту', 'минуты', 'минут')} назад`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Был(а) ${hours} ${pluralRu(hours, 'час', 'часа', 'часов')} назад`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `Был(а) ${days} ${pluralRu(days, 'день', 'дня', 'дней')} назад`;

    return 'Был(а) ' + new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

// ============================================================
// ГАЛОЧКИ СТАТУСА
// ============================================================

const CHECK_SVG_SINGLE = '<svg viewBox="0 0 12 11"><path d="M11.07.7a.5.5 0 0 0-.7 0L4.5 6.56 2.13 4.2a.5.5 0 0 0-.7.7l2.72 2.72a.5.5 0 0 0 .7 0L11.07 1.4a.5.5 0 0 0 0-.7z"/></svg>';

const CHECK_SVG_DOUBLE = '<svg viewBox="0 0 16 11"><path d="M11.07.7a.5.5 0 0 0-.7 0L4.5 6.56 2.13 4.2a.5.5 0 0 0-.7.7l2.72 2.72a.5.5 0 0 0 .7 0L11.07 1.4a.5.5 0 0 0 0-.7z"/><path d="M15.07.7a.5.5 0 0 0-.7 0L8.5 6.56 7.8 5.85l-.7.7 1.05 1.06a.5.5 0 0 0 .7 0L15.07 1.4a.5.5 0 0 0 0-.7z"/></svg>';

function checksMarkup(message) {
    const isRead = message.isRead || message.read;
    const isDelivered = message.isDelivered || message.delivered || isRead;

    if (isRead) return `<span class="msg-checks read">${CHECK_SVG_DOUBLE}</span>`;
    if (isDelivered) return `<span class="msg-checks delivered">${CHECK_SVG_DOUBLE}</span>`;
    return `<span class="msg-checks sent-only">${CHECK_SVG_SINGLE}</span>`;
}

// ============================================================
// АВАТАРКИ (безопасная версия — без inline onerror)
// ============================================================

function avatarMarkup(name, photo) {
    const src = getAvatarSrc(photo);
    const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
    const safeLetter = escapeHtml(letter);

    if (!src) {
        return `<div class="avatar-letter">${safeLetter}</div>`;
    }

    return `<img src="${src}" alt="" data-avatar-letter="${safeLetter}" class="avatar-img-safe">`;
}

document.addEventListener('error', function(e) {
    var img = e.target;
    if (!img || !img.classList || !img.classList.contains('avatar-img-safe')) return;
    var letter = img.getAttribute('data-avatar-letter') || '?';
    var parent = img.parentNode;
    if (!parent) return;
    parent.innerHTML = '<div class="avatar-letter">' + letter + '</div>';
}, true);

function renderChatHeader() {
    if (!currentChatPeer) return;

    const nameEl = document.getElementById('chatHeaderName');
    if (nameEl) nameEl.textContent = currentChatPeer.name || 'Пользователь';

    const statusEl = document.getElementById('chatHeaderStatus');
    if (statusEl) {
        const text = formatLastSeen(currentChatPeer.lastSeen, currentChatPeer.isOnline);
        statusEl.textContent = text;
        statusEl.classList.toggle('online', text === 'В сети');
    }

    const avatarEl = document.getElementById('chatHeaderAvatar');
    if (avatarEl) avatarEl.innerHTML = avatarMarkup(currentChatPeer.name, currentChatPeer.photo);
}

function startPresenceTicker() {
    stopPresenceTicker();
    presenceTimer = setInterval(() => {
        if (currentChatPeer && !currentChatPeer.isOnline) renderChatHeader();
    }, 30000);
}

function stopPresenceTicker() {
    if (presenceTimer) { clearInterval(presenceTimer); presenceTimer = null; }
}

// ============================================================
// БЕЙДЖ НЕПРОЧИТАННЫХ
// ============================================================

function updateMessagesBadge(totalUnread) {
    const badge = document.getElementById('messagesTabBadge');
    if (!badge) return;

    const count = Number(totalUnread) || 0;

    if (count > 0) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.style.display = 'flex';
    } else {
        badge.textContent = '0';
        badge.style.display = 'none';
    }
}

// ============================================================
// КАРТОЧКА ОБЪЯВЛЕНИЯ В ЧАТЕ
// ============================================================

async function loadChatAdCard(chatId) {
    const wrapper = document.getElementById('chatAdToggleWrapper');
    const card = document.getElementById('chatAdCard');
    const btn = document.getElementById('chatAdToggleBtn');
    if (!wrapper || !card) return;

    wrapper.style.display = 'none';
    card.style.display = 'none';
    if (btn) btn.classList.remove('expanded');
    currentChatAd = null;

    try {
        const res = await fetch(`/api/chats/${chatId}/meta`);
        if (!res.ok) return;
        const meta = await res.json();
        if (!meta.adId) return;

        let ad = (adsCache || []).find(a => String(a.id) === String(meta.adId));
        if (!ad) {
            const adsRes = await fetch('/api/ads');
            if (adsRes.ok) {
                const ads = await adsRes.json();
                ad = ads.find(a => String(a.id) === String(meta.adId));
            }
        }
        if (!ad) return;

        currentChatAd = ad;

        const photos = typeof normalizePhotos === 'function'
            ? normalizePhotos(ad.photos)
            : (Array.isArray(ad.photos) ? ad.photos : []);

        const imgEl = document.getElementById('chatAdCardImg');
        const titleEl = document.getElementById('chatAdCardTitle');
        const priceEl = document.getElementById('chatAdCardPrice');

        if (imgEl) imgEl.src = photos[0] || '';
        if (titleEl) titleEl.textContent = ad.title || '';
        if (priceEl) priceEl.textContent = typeof formatPriceText === 'function'
            ? formatPriceText(ad.price)
            : formatPrice(ad.price);

        wrapper.style.display = 'flex';
    } catch (e) {
        console.warn('loadChatAdCard:', e);
    }
}

function toggleChatAdCard() {
    const card = document.getElementById('chatAdCard');
    const btn = document.getElementById('chatAdToggleBtn');
    if (!card) return;

    const isOpen = card.style.display !== 'none';
    card.style.display = isOpen ? 'none' : 'flex';
    if (btn) btn.classList.toggle('expanded', !isOpen);
    if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
}

function openAdFromChat() {
    if (!currentChatAd) return;
    window.currentAdData = currentChatAd;
    if (typeof renderDetailModalContent === 'function') renderDetailModalContent(currentChatAd);
    navigateTo('detail');
}

// ============================================================
// SIGNALR
// ============================================================

function initSignalR() {
    connection = new signalR.HubConnectionBuilder()
        .withUrl("/chatHub")
        .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
        .build();

    connection.on("ReceiveMessage", (message) => {
        if (Number(currentChatId) === Number(message.chatId)) {
            appendMessageToUI(message);
            scrollToBottom();

            if (isChatVisible) {
                markChatRead(currentChatId);
                if (connection.state === signalR.HubConnectionState.Connected) {
                    connection.invoke("MarkMessagesRead", currentChatId, parseInt(currentUser.id)).catch(() => {});
                }
            }

            if (currentChatPeer && Number(message.senderId) === Number(currentChatPeer.id)) {
                currentChatPeer.isOnline = true;
                currentChatPeer.lastSeen = message.timestamp;
                renderChatHeader();
            }
        } else {
            fetchChatsFromServer();
            showToast("Новое сообщение");
        }
    });

    connection.on("MessageDelivered", (data) => {
        const el = document.querySelector(`.chat-message[data-msg-id="${data.messageId}"]`);
        if (!el) return;
        const checks = el.querySelector('.msg-checks');
        if (checks && !checks.classList.contains('read')) {
            checks.className = 'msg-checks delivered';
            checks.innerHTML = CHECK_SVG_DOUBLE;
        }
    });

    connection.on("MessagesRead", (data) => {
        if (!data.messageIds) return;
        data.messageIds.forEach(id => {
            const el = document.querySelector(`.chat-message[data-msg-id="${id}"]`);
            if (!el) return;
            const checks = el.querySelector('.msg-checks');
            if (checks) {
                checks.className = 'msg-checks read';
                checks.innerHTML = CHECK_SVG_DOUBLE;
            }
        });
        fetchChatsFromServer();
    });

    connection.on("ChatUpdated", () => fetchChatsFromServer());

    connection.on("PresenceChanged", (userId, isOnline, lastSeen) => {
        if (currentChatPeer && Number(userId) === Number(currentChatPeer.id)) {
            currentChatPeer.isOnline = isOnline;
            currentChatPeer.lastSeen = lastSeen;
            renderChatHeader();
        }
        fetchChatsFromServer();
    });

    connection.onreconnecting(() => console.log("[SignalR] Reconnecting..."));

    connection.onreconnected(() => {
        console.log("[SignalR] Reconnected");
        registerPresence();
        if (currentChatId) {
            connection.invoke("JoinChatRoom", currentChatId).catch(() => {});
        }
        fetchChatsFromServer();
    });

    connection.onclose(() => console.log("[SignalR] Connection closed"));

    connection.start()
        .then(() => {
            console.log("[SignalR] Connected");
            registerPresence();
            fetchChatsFromServer();
        })
        .catch(err => console.error("[SignalR] Connection Error:", err.toString()));
}

async function syncMyProfile() {
    if (!currentUser || !currentUser.id) return;

    const uid = parseInt(currentUser.id);
    const name = currentUser.firstName || currentUser.username || `Пользователь ${uid}`;

    try {
        const res = await fetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: uid,
                name: name,
                username: currentUser.username || null,
                photo: currentUser.photoUrl || null
            })
        });

        if (res.ok) {
            const saved = await res.json();
            if (saved.name && currentUser.isGuest) currentUser.firstName = saved.name;
            if (saved.photo) {
                currentUser.photoUrl = saved.photo;
                if (typeof setupProfile === 'function') setupProfile();
            }
        }
    } catch (e) { console.warn('Profile sync failed:', e); }
}

async function registerPresence() {
    if (!connection || connection.state !== signalR.HubConnectionState.Connected) return;
    if (!currentUser || !currentUser.id) return;

    await syncMyProfile();

    const uid = parseInt(currentUser.id);
    const name = currentUser.firstName || `Пользователь ${uid}`;
    const photo = currentUser.photoUrl || null;

    try {
        await connection.invoke("JoinUserGroup", uid, name, currentUser.username || null, photo);
    } catch (e) { console.error("Presence error:", e); }

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
        if (connection.state === signalR.HubConnectionState.Connected) {
            connection.invoke("Heartbeat", uid).catch(() => {});
        }
    }, 60000);
}

// ============================================================
// СПИСОК ЧАТОВ
// ============================================================

async function fetchChatsFromServer() {
    if (!currentUser || !currentUser.id) return;
    try {
        const response = await fetch(`/api/chats/user/${currentUser.id}`);
        if (response.ok) renderMessagesList(await response.json());
    } catch (e) { console.error("Ошибка загрузки чатов:", e); }
}

function renderMessagesList(chats) {
    const container = document.getElementById('messagesList');
    if (!container) return;

    closeOpenedChatItem();
    container.innerHTML = '';

    if (!chats || chats.length === 0) {
        updateMessagesBadge(0);
        if (typeof updateAllEmptyStates === 'function') updateAllEmptyStates();
        return;
    }

    chats.forEach(chat => {
        const peer = {
            id: chat.otherUserId,
            name: chat.otherUserName,
            username: chat.otherUserUsername,
            photo: chat.otherUserPhoto,
            lastSeen: chat.otherUserLastSeen,
            isOnline: chat.otherUserIsOnline
        };

        const msgs = stableSortByTime(chat.messages || []);
        const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
        let preview = 'Нет сообщений';
        if (lastMsg) preview = lastMsg.image ? '📷 Фотография' : (lastMsg.text || '');

        const wrapper = document.createElement('div');
        wrapper.className = 'message-item-wrapper';

        const deleteBg = document.createElement('div');
        deleteBg.className = 'message-delete-bg';
        deleteBg.innerHTML = `
            <svg viewBox="0 0 24 24">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                <line x1="10" y1="11" x2="10" y2="17"/>
                <line x1="14" y1="11" x2="14" y2="17"/>
            </svg>
            <span>Удалить</span>`;

        const deleteHit = document.createElement('button');
        deleteHit.className = 'message-delete-btn';
        deleteHit.type = 'button';
        deleteHit.setAttribute('aria-label', 'Удалить чат');
        deleteHit.onclick = (e) => {
            e.stopPropagation();
            deleteChatFromList(chat.id);
        };

        const item = document.createElement('div');
        item.className = 'message-item';

        const onlineDot = peer.isOnline ? '<span class="avatar-online-dot"></span>' : '';
        const unread = Number(chat.unreadCount) || 0;
        const badge = unread > 0 ? `<div class="unread-badge">${unread > 99 ? '99+' : unread}</div>` : '';

        item.innerHTML = `
            <div class="message-avatar-wrap">
                <div class="message-avatar">${avatarMarkup(peer.name, peer.photo)}</div>
                ${onlineDot}
            </div>
            <div class="message-content">
                <div class="message-name">${escapeHtml(peer.name || 'Пользователь')}</div>
                <div class="message-preview">${escapeHtml(preview)}</div>
            </div>
            ${badge}`;

        wrapper.appendChild(deleteBg);
        wrapper.appendChild(item);
        wrapper.appendChild(deleteHit);
        container.appendChild(wrapper);

        initChatSwipe(item, deleteBg, deleteHit, chat, peer);
    });

    const totalUnread = chats.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
    updateMessagesBadge(totalUnread);

    if (typeof updateAllEmptyStates === 'function') updateAllEmptyStates();
}

// ============================================================
// СВАЙП ЧАТА В СПИСКЕ (удаление ТОЛЬКО свайпом)
// ============================================================

const CHAT_SWIPE_WIDTH = 120;
let openedChatItem = null;

function closeOpenedChatItem() {
    if (!openedChatItem) return;
    const { item, bg, hit } = openedChatItem;
    item.style.transform = 'translateX(0)';
    bg.classList.remove('visible');
    hit.classList.remove('visible');
    openedChatItem = null;
}

function openChatItem(item, bg, hit) {
    closeOpenedChatItem();
    item.style.transform = `translateX(-${CHAT_SWIPE_WIDTH}px)`;
    bg.classList.add('visible');
    hit.classList.add('visible');
    openedChatItem = { item, bg, hit };
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

function initChatSwipe(item, bg, hit, chat, peer) {
    let startX = 0, startY = 0, currentX = 0;
    let swiping = false, moved = false, isHorizontal = false;

    item.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        currentX = startX;
        swiping = true;
        moved = false;
        isHorizontal = false;
        item.classList.add('swiping');
    }, { passive: true });

    item.addEventListener('touchmove', (e) => {
        if (!swiping) return;

        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;
        const dx = startX - x;
        const dy = Math.abs(startY - y);

        if (!moved && (Math.abs(dx) > 6 || dy > 6)) {
            moved = true;
            isHorizontal = Math.abs(dx) > dy;
        }

        if (!isHorizontal) return;

        currentX = x;
        if (dx > 0) {
            item.style.transform = `translateX(-${Math.min(dx, CHAT_SWIPE_WIDTH)}px)`;
        } else {
            const base = openedChatItem && openedChatItem.item === item ? CHAT_SWIPE_WIDTH : 0;
            const shift = Math.max(0, base + dx);
            item.style.transform = `translateX(-${shift}px)`;
        }
    }, { passive: true });

    item.addEventListener('touchend', () => {
        if (!swiping) return;
        swiping = false;
        item.classList.remove('swiping');

        if (!isHorizontal) {
            if (!openedChatItem || openedChatItem.item !== item) {
                item.style.transform = 'translateX(0)';
            }
            return;
        }

        const dx = startX - currentX;
        const wasOpen = openedChatItem && openedChatItem.item === item;
        const threshold = wasOpen ? CHAT_SWIPE_WIDTH / 3 : CHAT_SWIPE_WIDTH / 2;

        if (dx > threshold) {
            openChatItem(item, bg, hit);
        } else {
            item.style.transform = 'translateX(0)';
            bg.classList.remove('visible');
            hit.classList.remove('visible');
            if (wasOpen) openedChatItem = null;
        }
    });

    item.addEventListener('click', (e) => {
        if (moved) { moved = false; return; }

        if (openedChatItem && openedChatItem.item !== item) {
            closeOpenedChatItem();
            return;
        }

        if (openedChatItem && openedChatItem.item === item) {
            closeOpenedChatItem();
            return;
        }

        openChatFromServer(chat, peer);
    });

    item.addEventListener('mousedown', (e) => {
        startX = e.clientX;
        moved = false;
    });
}

async function deleteChatFromList(chatId) {
    if (!confirm('Удалить чат и всю переписку?')) return;

    try {
        const res = await fetch(`/api/chats/${chatId}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('HTTP ' + res.status);

        closeOpenedChatItem();
        await fetchChatsFromServer();

        if (Number(currentChatId) === Number(chatId)) {
            currentChatId = null;
            currentChatPeer = null;
            isChatVisible = false;
            if (typeof goBack === 'function') goBack();
        }

        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
        showToast('Чат удалён');
    } catch (e) {
        console.error('deleteChatFromList:', e);
        showToast('Не удалось удалить чат');
    }
}

document.addEventListener('click', (e) => {
    if (!openedChatItem) return;
    if (!e.target.closest('.message-item-wrapper')) {
        closeOpenedChatItem();
    }
});

// ============================================================
// ОТКРЫТИЕ ЧАТА
// ============================================================

async function startChatWithSeller(adId, sellerId, sellerName, sellerPhoto) {
    if (!connection || connection.state !== signalR.HubConnectionState.Connected) {
        showToast("Нет соединения с сервером");
        return;
    }

    try {
        const existingRes = await fetch(`/api/chats/user/${currentUser.id}`);
        if (existingRes.ok) {
            const chats = await existingRes.json();
            const existing = chats.find(c =>
                Number(c.adId) === Number(adId) &&
                (Number(c.buyerId) === Number(sellerId) || Number(c.sellerId) === Number(sellerId)) &&
                (Number(c.buyerId) === Number(currentUser.id) || Number(c.sellerId) === Number(currentUser.id))
            );
            if (existing) {
                const peer = {
                    id: existing.otherUserId,
                    name: existing.otherUserName,
                    username: existing.otherUserUsername,
                    photo: existing.otherUserPhoto,
                    lastSeen: existing.otherUserLastSeen,
                    isOnline: existing.otherUserIsOnline
                };
                await openChatFromServer(existing, peer);
                return;
            }
        }

        const chat = await new Promise((resolve) => {
            const handler = (c) => { connection.off("ChatReady", handler); resolve(c); };
            connection.on("ChatReady", handler);

            connection.invoke("GetOrCreateChat",
                parseInt(adId), parseInt(currentUser.id), parseInt(sellerId)
            ).catch(err => {
                connection.off("ChatReady", handler);
                console.error(err);
                resolve(null);
            });

            setTimeout(() => { connection.off("ChatReady", handler); resolve(null); }, 8000);
        });

        if (!chat) { showToast("Не удалось создать чат"); return; }

        let peer = {
            id: parseInt(sellerId),
            name: sellerName,
            photo: sellerPhoto,
            lastSeen: null,
            isOnline: false
        };

        try {
            const r = await fetch(`/api/users/${sellerId}`);
            if (r.ok) {
                const u = await r.json();
                peer = {
                    id: u.id,
                    name: u.name || sellerName,
                    username: u.username,
                    photo: u.photo || sellerPhoto,
                    lastSeen: u.lastSeen,
                    isOnline: u.isOnline
                };
            }
        } catch (e) {}

        await openChatFromServer(chat, peer);

    } catch (err) { console.error("Error starting chat:", err); }
}

async function openChatFromServer(chat, peer) {
    currentChatId = parseInt(chat.id);
    currentChatPeer = peer || {
        id: chat.otherUserId,
        name: chat.otherUserName,
        username: chat.otherUserUsername,
        photo: chat.otherUserPhoto,
        lastSeen: chat.otherUserLastSeen,
        isOnline: chat.otherUserIsOnline
    };

    isChatVisible = true;

    renderChatHeader();
    startPresenceTicker();

    const chatScreen = document.getElementById('chatScreen');
    if (chatScreen) {
        chatScreen.dataset.chatId = String(currentChatId);
        chatScreen.dataset.peerId = String(currentChatPeer.id || '');
    }

    attachedChatPhotos = [];
    renderAttachedPhotos();

    navigateTo('chat');
    checkChatInput();

    if (connection && connection.state === signalR.HubConnectionState.Connected) {
        try {
            await connection.invoke("JoinChatRoom", currentChatId);
        } catch (err) { console.error("Error joining chat room:", err); }
    }

    try {
        const response = await fetch(`/api/chats/${currentChatId}/messages`);
        if (response.ok) renderChatHistory(await response.json());
    } catch (e) { console.error(e); }

    loadChatAdCard(currentChatId);

    markChatRead(currentChatId);
    if (connection && connection.state === signalR.HubConnectionState.Connected) {
        connection.invoke("MarkMessagesRead", currentChatId, parseInt(currentUser.id)).catch(() => {});
    }

    setTimeout(() => fetchChatsFromServer(), 500);
}

async function markChatRead(chatId) {
    if (!chatId) return;
    try {
        await fetch(`/api/chats/${chatId}/read?userId=${currentUser.id}`, { method: 'POST' });
    } catch (e) {}
}

function openOtherProfileFromChat() {
    if (!currentChatPeer) return;
    navigateTo('otherProfile', {
        userId: currentChatPeer.id,
        userName: currentChatPeer.name,
        userUsername: currentChatPeer.username,
        userPhoto: currentChatPeer.photo
    });
}

// ============================================================
// РЕНДЕР СООБЩЕНИЙ
// ============================================================

function renderChatHistory(messages) {
    const container = ensureFeedDirection();
    if (!container) return;

    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');

    container.innerHTML = '';
    if (overlay) container.appendChild(overlay);
    if (widget) container.appendChild(widget);

    const spacer = document.createElement('div');
    spacer.className = 'chat-top-spacer';
    container.appendChild(spacer);

    if (!messages || messages.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'chat-empty-hint';
        empty.textContent = 'Начните диалог';
        container.appendChild(empty);
        return;
    }

    const sorted = stableSortByTime(messages);

    sorted.forEach(msg => {
        container.appendChild(buildMessageElement(msg));
    });

    scrollToBottom();
}

function buildMessageElement(message) {
    const isSent = Number(message.senderId) === Number(currentUser.id);
    const div = document.createElement('div');
    div.className = `chat-message ${isSent ? 'sent' : 'received'} ${message.image ? 'photo-msg' : ''}`;
    div.dataset.msgId = message.id;
    div.dataset.ts = String(toMs(message.timestamp));

    const date = parseServerDate(message.timestamp) || new Date();
    const time = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    // Если изменено — "Изм." вместо галочек
    let statusHtml = '';
    if (isSent) {
        statusHtml = message.edited
            ? '<span class="msg-edited-mark">Изм.</span>'
            : checksMarkup(message);
    } else if (message.edited) {
        statusHtml = '<span class="msg-edited-mark">Изм.</span>';
    }

    // Блок ответа над сообщением
    let replyHtml = '';
    if (message.replyToId && message.replyToName) {
        const replyPreview = message.replyToIsImage ? '📷 Фотография' : (message.replyToText || '');
        replyHtml = `
            <div class="msg-reply-block" onclick="event.stopPropagation(); scrollToMessage(${message.replyToId})">
                <div class="msg-reply-name">${escapeHtml(message.replyToName)}</div>
                <div class="msg-reply-text">${escapeHtml(replyPreview)}</div>
            </div>`;
    }

    if (message.image) {
        div.innerHTML = `
            ${replyHtml}
            <div class="photo-container">
                <img src="${message.image}" alt="Фото" class="avatar-img-safe" data-avatar-letter="📷">
                <div class="photo-time-badge">
                    <span class="photo-time-text">${time}</span>${statusHtml}
                </div>
            </div>`;
        const pc = div.querySelector('.photo-container');
        if (pc) pc.onclick = (e) => {
            if (e.target.closest('.photo-time-badge')) return;
            openFullscreenViewer(message.image);
        };
    } else {
        div.innerHTML = `
            ${replyHtml}
            <div class="msg-text-content">${escapeHtml(message.text || '')}</div>
            <div class="msg-meta">${time}${statusHtml}</div>`;
    }

    initMessageLongPress(div, message.id, isSent);
    return div;
}

function appendMessageToUI(message) {
    const container = ensureFeedDirection();
    if (!container) return;
    if (message.id && container.querySelector(`[data-msg-id="${message.id}"]`)) return;

    const hint = container.querySelector('.chat-empty-hint');
    if (hint) hint.remove();

    const el = buildMessageElement(message);
    const newTs = toMs(message.timestamp);

    const existing = container.querySelectorAll('.chat-message');
    let anchor = null;

    for (const node of existing) {
        const ts = Number(node.dataset.ts) || 0;
        if (ts > newTs) { anchor = node; break; }
    }

    if (anchor) container.insertBefore(el, anchor);
    else container.appendChild(el);
}

function scrollToBottom() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
    });
}

// ============================================================
// ОТПРАВКА (и сохранение редактирования)
// ============================================================

async function sendMessage() {
    const input = document.getElementById('chatInput');
    if (!input || !connection) return;

    const text = input.value.trim();
    const photos = [...attachedChatPhotos];
    if (!text && photos.length === 0) return;

    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;
    const chatId = parseInt(chatScreen.dataset.chatId);
    if (!Number.isFinite(chatId)) return;

    // === РЕЖИМ РЕДАКТИРОВАНИЯ ===
    if (editingMessageId) {
        if (!text) { showToast('Сообщение не может быть пустым'); return; }

        try {
            const res = await fetch(`/api/chats/${chatId}/messages/${editingMessageId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: currentUser.id, text: text })
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);

            const updated = await res.json();

            const el = document.querySelector(`.chat-message[data-msg-id="${editingMessageId}"]`);
            if (el) {
                const contentDiv = el.querySelector('.msg-text-content');
                if (contentDiv) contentDiv.textContent = updated.text;

                const meta = el.querySelector('.msg-meta');
                if (meta) {
                    const checks = meta.querySelector('.msg-checks');
                    if (checks) checks.remove();
                    if (!meta.querySelector('.msg-edited-mark')) {
                        const mark = document.createElement('span');
                        mark.className = 'msg-edited-mark';
                        mark.textContent = 'Изм.';
                        meta.appendChild(mark);
                    }
                }
            }

            cancelEdit();
            if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
            fetchChatsFromServer();
        } catch (e) {
            console.error('editMessage:', e);
            showToast('Не удалось изменить сообщение');
        }
        return;
    }

    // === ОБЫЧНАЯ ОТПРАВКА ===
    if (connection.state === signalR.HubConnectionState.Reconnecting) {
        showToast("Переподключение...");
        try {
            await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('timeout')), 5000);
                const handler = () => { clearTimeout(timeout); resolve(); };
                connection.onreconnected(handler);
            });
        } catch (e) {
            showToast("Нет соединения, попробуйте ещё раз");
            return;
        }
    }

    if (connection.state !== signalR.HubConnectionState.Connected) {
        try {
            await connection.start();
        } catch (e) {
            showToast("Нет соединения, попробуйте ещё раз");
            return;
        }
    }

    const uid = parseInt(currentUser.id);
    const replyId = replyToMessage ? parseInt(replyToMessage.id) : null;

    input.value = '';
    input.style.height = 'auto';
    attachedChatPhotos = [];
    renderAttachedPhotos();
    checkChatInput();
    cancelReply();

    try {
        if (text) await connection.invoke("SendMessage", chatId, uid, text, null, replyId);
        for (const src of photos) {
            await connection.invoke("SendMessage", chatId, uid, "", src, replyId);
        }
    } catch (err) {
        console.error("Send error:", err);
        showToast("Не удалось отправить сообщение");
    }
}

// ============================================================
// ВЛОЖЕНИЯ
// ============================================================

function checkChatInput() {
    const input = document.getElementById('chatInput');
    const btn = document.getElementById('chatSendBtn');
    if (!input || !btn) return;

    const hasContent = input.value.trim().length > 0 || attachedChatPhotos.length > 0;
    btn.classList.toggle('active', hasContent);

    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 100) + 'px';
}

function compressChatImage(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const MAX = 1024;
            let w = img.width, h = img.height;
            if (w > MAX || h > MAX) {
                const k = Math.min(MAX / w, MAX / h);
                w = Math.round(w * k); h = Math.round(h * k);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            callback(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = () => showToast("Не удалось прочитать изображение");
        img.src = e.target.result;
    };
    reader.onerror = () => showToast("Ошибка чтения файла");
    reader.readAsDataURL(file);
}

function handleChatPhotoSelect(event) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const remaining = 10 - attachedChatPhotos.length;
    if (remaining <= 0) {
        showToast("Максимум 10 вложений");
        event.target.value = '';
        return;
    }

    const toProcess = files.slice(0, remaining);
    let done = 0;

    toProcess.forEach(file => {
        compressChatImage(file, (dataUrl) => {
            attachedChatPhotos.push(dataUrl);
            if (++done === toProcess.length) {
                renderAttachedPhotos();
                checkChatInput();
            }
        });
    });

    event.target.value = '';
}

function renderAttachedPhotos() {
    const container = document.getElementById('attachedPhotosContainer');
    if (!container) return;

    container.innerHTML = '';
    if (attachedChatPhotos.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';

    attachedChatPhotos.forEach((src, index) => {
        const item = document.createElement('div');
        item.className = 'attached-photo-item';

        const img = document.createElement('img');
        img.src = src;
        img.alt = 'Вложение';

        const btn = document.createElement('button');
        btn.className = 'remove-attached-btn';
        btn.type = 'button';
        btn.innerHTML = `<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            removeAttachedPhoto(index);
        });

        item.appendChild(img);
        item.appendChild(btn);
        container.appendChild(item);
    });
}

function removeAttachedPhoto(index) {
    const i = Number(index);
    if (!Number.isFinite(i)) return;
    attachedChatPhotos.splice(i, 1);
    renderAttachedPhotos();
    checkChatInput();
}

// ============================================================
// ДЕЙСТВИЯ С СООБЩЕНИЕМ (long press + свайп влево = ответ)
// ============================================================

function initMessageLongPress(msgElement, msgId, isMine) {
    msgElement.addEventListener('contextmenu', e => e.preventDefault());

    let timer = null;
    let startX = 0, startY = 0;
    let swiping = false, triggered = false;

    const start = (x, y) => {
        if (editingMessageId) return;
        startX = x; startY = y;
        swiping = true; triggered = false;
        timer = setTimeout(() => {
            if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
            showMessageActions(msgId, isMine);
        }, 500);
    };

    const move = (x, y) => {
        if (!swiping) return;
        const dx = startX - x;
        const dy = Math.abs(startY - y);

        if (Math.abs(dx) > 8 || dy > 8) {
            if (timer) { clearTimeout(timer); timer = null; }
        }

        // Свайп влево → ответ
        if (dx > 40 && dy < 30 && !triggered) {
            triggered = true;
            swiping = false;
            if (timer) { clearTimeout(timer); timer = null; }
            if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
            msgElement.style.transition = 'transform 0.15s';
            msgElement.style.transform = 'translateX(-20px)';
            setTimeout(() => {
                msgElement.style.transform = '';
                setTimeout(() => { msgElement.style.transition = ''; }, 150);
            }, 150);
            selectedMessageId = msgId;
            selectedMessageIsMine = isMine;
            startReplyMessage();
        }
    };

    const end = () => {
        swiping = false;
        if (timer) { clearTimeout(timer); timer = null; }
    };

    msgElement.addEventListener('touchstart', (e) => {
        start(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    msgElement.addEventListener('touchmove', (e) => {
        move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    msgElement.addEventListener('touchend', end);
    msgElement.addEventListener('mousedown', (e) => start(e.clientX, e.clientY));
    msgElement.addEventListener('mouseup', end);
}

function showMessageActions(msgId, isMine) {
    selectedMessageId = msgId;
    selectedMessageIsMine = !!isMine;

    const msgEl = document.querySelector(`.chat-message[data-msg-id="${msgId}"]`);
    const isPhoto = msgEl && msgEl.classList.contains('photo-msg');

    // Чужие — только "Ответить". Фото — без "Изменить"
    const editBtn = document.getElementById('menuEditBtn');
    const deleteBtn = document.getElementById('menuDeleteBtn');
    if (editBtn) editBtn.style.display = (isMine && !isPhoto) ? 'flex' : 'none';
    if (deleteBtn) deleteBtn.style.display = isMine ? 'flex' : 'none';

    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');

    if (overlay) overlay.classList.add('active');
    if (msgEl) msgEl.classList.add('msg-selected');

    // Растягиваем ленту на весь экран, убираем поле ввода (нет белой полосы)
    const chatScreen = document.getElementById('chatScreen');
    if (chatScreen) chatScreen.classList.add('msg-menu-open');

    // Скрываем пилюлю, карточку объявления и баннеры
    const toHide = [
        document.querySelector('.chat-header-pill-container'),
        document.getElementById('chatAdToggleWrapper'),
        document.getElementById('replyBanner'),
        document.getElementById('editBanner'),
        document.getElementById('attachedPhotosContainer')
    ];
    toHide.forEach(el => { if (el) el.classList.add('msg-action-dimmed'); });

    if (widget) {
        widget.classList.add('active');
        if (msgEl) {
            requestAnimationFrame(() => {
                const rect = msgEl.getBoundingClientRect();
                const widgetWidth = widget.offsetWidth || 180;
                const widgetHeight = widget.offsetHeight || 140;

                let left = isMine ? rect.right - widgetWidth : rect.left;
                left = Math.max(12, Math.min(left, window.innerWidth - widgetWidth - 12));

                // Последние 3 сообщения — меню НАД сообщением, остальные — ПОД
                const allMsgs = Array.from(document.querySelectorAll('.chat-message'));
                const idx = allMsgs.indexOf(msgEl);
                const isLastThree = idx >= allMsgs.length - 3;

                let top;
                if (isLastThree) {
                    top = rect.top - widgetHeight - 8;
                    if (top < 80) top = rect.bottom + 8;
                } else {
                    top = rect.bottom + 8;
                    if (top + widgetHeight > window.innerHeight - 80) top = rect.top - widgetHeight - 8;
                }

                widget.style.left = left + 'px';
                widget.style.top = top + 'px';
                widget.style.transform = 'none';
                widget.style.bottom = 'auto';
            });
        }
    }
}

function closeMessageActions() {
    selectedMessageId = null;
    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');
    if (overlay) overlay.classList.remove('active');
    if (widget) widget.classList.remove('active');
    document.querySelectorAll('.chat-message.msg-selected').forEach(el => el.classList.remove('msg-selected'));
    document.querySelectorAll('.msg-action-dimmed').forEach(el => el.classList.remove('msg-action-dimmed'));

    const chatScreen = document.getElementById('chatScreen');
    if (chatScreen) chatScreen.classList.remove('msg-menu-open');
}

// ---------- УДАЛЕНИЕ С ПОДТВЕРЖДЕНИЕМ ----------

function deleteSelectedMessage() {
    if (!selectedMessageId) return;
    const msgId = selectedMessageId;
    closeMessageActions();
    showDeleteConfirm(msgId);
}

function showDeleteConfirm(msgId) {
    let modal = document.getElementById('deleteConfirmModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'deleteConfirmModal';
        modal.className = 'delete-confirm-overlay';
        modal.innerHTML = `
            <div class="delete-confirm-box">
                <div class="delete-confirm-text">Вы действительно хотите удалить это сообщение?</div>
                <div class="delete-confirm-buttons">
                    <button class="delete-confirm-btn cancel" type="button" id="deleteCancelBtn">Нет</button>
                    <button class="delete-confirm-btn confirm" type="button" id="deleteYesBtn">Да</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
    }

    modal.classList.add('active');

    const yesBtn = document.getElementById('deleteYesBtn');
    const noBtn = document.getElementById('deleteCancelBtn');

    yesBtn.onclick = async () => {
        modal.classList.remove('active');
        await performDeleteMessage(msgId);
    };
    noBtn.onclick = () => {
        modal.classList.remove('active');
    };
}

async function performDeleteMessage(msgId) {
    if (!currentChatId) return;

    try {
        const res = await fetch(`/api/chats/${currentChatId}/messages/${msgId}?userId=${currentUser.id}`, {
            method: 'DELETE'
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);

        const el = document.querySelector(`.chat-message[data-msg-id="${msgId}"]`);
        if (el) el.remove();

        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
        fetchChatsFromServer();
    } catch (e) {
        console.error('deleteMessage:', e);
        showToast('Не удалось удалить сообщение');
    }
}

// ---------- РЕДАКТИРОВАНИЕ ЧЕРЕЗ ПОЛЕ ВВОДА ----------

function startEditMessage() {
    if (!selectedMessageId) return;

    const msgDiv = document.querySelector(`.chat-message[data-msg-id="${selectedMessageId}"]`);
    if (!msgDiv) { closeMessageActions(); return; }

    const contentDiv = msgDiv.querySelector('.msg-text-content');
    if (!contentDiv) {
        showToast('Можно редактировать только текстовые сообщения');
        closeMessageActions();
        return;
    }

    editingMessageId = selectedMessageId;
    closeMessageActions();

    const input = document.getElementById('chatInput');
    if (input) {
        input.value = contentDiv.innerText.trim();
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
        checkChatInput();
    }

    showEditBanner();
}

function showEditBanner() {
    let banner = document.getElementById('editBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'editBanner';
        banner.className = 'edit-banner';
        banner.innerHTML = `
            <span class="edit-banner-text">
                <svg viewBox="0 0 24 24" width="14" height="14" style="vertical-align:-2px;margin-right:4px;"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                Редактирование сообщения
            </span>
            <button class="edit-banner-cancel" type="button" onclick="cancelEdit()">✕</button>`;
        const inputArea = document.querySelector('.chat-input-area');
        if (inputArea && inputArea.parentNode) {
            inputArea.parentNode.insertBefore(banner, inputArea);
        }
    }
    banner.style.display = 'flex';
}

function cancelEdit() {
    editingMessageId = null;
    const banner = document.getElementById('editBanner');
    if (banner) banner.style.display = 'none';
    const input = document.getElementById('chatInput');
    if (input) { input.value = ''; checkChatInput(); }
}

// Совместимость со старым вызовом
function confirmEdit(chatId, msgId) {
    sendMessage();
}

// ============================================================
// ОТВЕТ НА СООБЩЕНИЕ
// ============================================================

function startReplyMessage() {
    if (!selectedMessageId) return;

    const msgEl = document.querySelector(`.chat-message[data-msg-id="${selectedMessageId}"]`);
    if (!msgEl) { closeMessageActions(); return; }

    const contentDiv = msgEl.querySelector('.msg-text-content');
    const isImage = msgEl.classList.contains('photo-msg');
    const isMine = msgEl.classList.contains('sent');

    replyToMessage = {
        id: selectedMessageId,
        text: isImage ? '📷 Фотография' : (contentDiv ? contentDiv.innerText.trim() : ''),
        name: isMine ? (currentUser.firstName || 'Вы') : (currentChatPeer?.name || 'Собеседник'),
        isImage: isImage
    };

    closeMessageActions();
    showReplyBanner();

    const input = document.getElementById('chatInput');
    if (input) input.focus();
}

function showReplyBanner() {
    const banner = document.getElementById('replyBanner');
    if (!banner || !replyToMessage) return;

    const nameEl = document.getElementById('replyBannerName');
    const textEl = document.getElementById('replyBannerText');
    if (nameEl) nameEl.textContent = 'В ответ ' + replyToMessage.name;
    if (textEl) textEl.textContent = replyToMessage.text.length > 60
        ? replyToMessage.text.substring(0, 60) + '…'
        : replyToMessage.text;

    banner.style.display = 'flex';
}

function cancelReply() {
    replyToMessage = null;
    const banner = document.getElementById('replyBanner');
    if (banner) banner.style.display = 'none';
}

function scrollToMessage(msgId) {
    const el = document.querySelector(`.chat-message[data-msg-id="${msgId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('msg-highlight');
    setTimeout(() => el.classList.remove('msg-highlight'), 1500);
}

// ============================================================
// ОТСЛЕЖИВАНИЕ ВИДИМОСТИ ЧАТА
// ============================================================

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        isChatVisible = false;
    } else {
        const chatScreen = document.getElementById('chatScreen');
        if (chatScreen && chatScreen.classList.contains('active') && currentChatId) {
            isChatVisible = true;
            markChatRead(currentChatId);
            if (connection && connection.state === signalR.HubConnectionState.Connected) {
                connection.invoke("MarkMessagesRead", currentChatId, parseInt(currentUser.id)).catch(() => {});
            }
        }
    }
});

// ============================================================
// INIT
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    initSignalR();

    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('input', checkChatInput);
        chatInput.addEventListener('keypress', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
        checkChatInput();
    }
});

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    initSignalR,
    syncMyProfile,
    registerPresence,
    fetchChatsFromServer,
    renderMessagesList,
    updateMessagesBadge,
    startChatWithSeller,
    openChatFromServer,
    openOtherProfileFromChat,
    renderChatHistory,
    appendMessageToUI,
    scrollToBottom,
    sendMessage,
    checkChatInput,
    handleChatPhotoSelect,
    renderAttachedPhotos,
    removeAttachedPhoto,
    initMessageLongPress,
    showMessageActions,
    closeMessageActions,
    deleteSelectedMessage,
    startEditMessage,
    confirmEdit,
    cancelEdit,
    showDeleteConfirm,
    performDeleteMessage,
    startReplyMessage,
    cancelReply,
    scrollToMessage,
    formatLastSeen,
    renderChatHeader,
    avatarMarkup,
    checksMarkup,
    toMs,
    parseServerDate,
    stableSortByTime,
    ensureFeedDirection,
    initChatSwipe,
    deleteChatFromList,
    closeOpenedChatItem,
    openChatItem,
    loadChatAdCard,
    toggleChatAdCard,
    openAdFromChat
});