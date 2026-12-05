// js/chat.js
let connection = null;
let attachedChatPhotos = [];
let currentChatId = null;
let currentChatPeer = null;
let presenceTimer = null;
let heartbeatTimer = null;

function ensureFeedDirection() {
    const container = document.getElementById('chatMessages');
    if (!container) return null;
    container.style.flexDirection = 'column';
    container.style.justifyContent = 'flex-start';
    return container;
}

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

function avatarMarkup(name, photo) {
    const src = getAvatarSrc(photo);
    if (src) {
        return `<img src="${src}" alt="" onerror="this.parentNode.innerHTML='<div class=&quot;avatar-letter&quot;>${escapeHtml((name || '?').charAt(0).toUpperCase())}</div>'">`;
    }
    const letter = (name || '?').trim().charAt(0).toUpperCase();
    return `<div class="avatar-letter">${escapeHtml(letter)}</div>`;
}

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

function initSignalR() {
    connection = new signalR.HubConnectionBuilder()
        .withUrl("/chatHub")
        .withAutomaticReconnect()
        .build();

    connection.on("ReceiveMessage", (message) => {
        if (Number(currentChatId) === Number(message.chatId)) {
            appendMessageToUI(message);
            scrollToBottom();
            markChatRead(currentChatId);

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

    connection.on("ChatUpdated", () => fetchChatsFromServer());

    connection.on("PresenceChanged", (userId, isOnline, lastSeen) => {
        if (currentChatPeer && Number(userId) === Number(currentChatPeer.id)) {
            currentChatPeer.isOnline = isOnline;
            currentChatPeer.lastSeen = lastSeen;
            renderChatHeader();
        }
        fetchChatsFromServer();
    });

    connection.onreconnected(() => registerPresence());

    connection.start()
        .then(() => {
            console.log("SignalR Connected");
            registerPresence();
            fetchChatsFromServer();
        })
        .catch(err => console.error("SignalR Connection Error: ", err.toString()));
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
            if (saved.photo && !currentUser.photoUrl) currentUser.photoUrl = saved.photo;
        }
    } catch (e) {
        console.warn('Profile sync failed:', e);
    }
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
    } catch (e) {
        console.error("Presence error:", e);
    }

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
        if (connection.state === signalR.HubConnectionState.Connected) {
            connection.invoke("Heartbeat", uid).catch(() => {});
        }
    }, 60000);
}

async function fetchChatsFromServer() {
    if (!currentUser || !currentUser.id) return;
    try {
        const response = await fetch(`/api/chats/user/${currentUser.id}`);
        if (response.ok) renderMessagesList(await response.json());
    } catch (e) {
        console.error("Ошибка загрузки чатов:", e);
    }
}

function renderMessagesList(chats) {
    const container = document.getElementById('messagesList');
    if (!container) return;

    container.innerHTML = '';

    if (!chats || chats.length === 0) {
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

        const item = document.createElement('div');
        item.className = 'message-item';
        item.onclick = () => openChatFromServer(chat, peer);

        const onlineDot = peer.isOnline ? '<span class="avatar-online-dot"></span>' : '';
        const badge = chat.unreadCount > 0 ? `<div class="unread-badge">${chat.unreadCount}</div>` : '';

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

        wrapper.appendChild(item);
        container.appendChild(wrapper);
    });

    if (typeof updateAllEmptyStates === 'function') updateAllEmptyStates();
}

async function startChatWithSeller(adId, sellerId, sellerName, sellerPhoto) {
    if (!connection || connection.state !== signalR.HubConnectionState.Connected) {
        showToast("Нет соединения с сервером");
        return;
    }

    try {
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

    } catch (err) {
        console.error("Error starting chat:", err);
    }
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
        } catch (err) {
            console.error("Error joining chat room:", err);
        }
    }

    try {
        const response = await fetch(`/api/chats/${currentChatId}/messages`);
        if (response.ok) renderChatHistory(await response.json());
    } catch (e) {
        console.error(e);
    }

    markChatRead(currentChatId);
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
    const editedMark = message.edited ? ' <span style="opacity:.6">(ред)</span>' : '';

    if (message.image) {
        div.innerHTML = `
            <div class="photo-container">
                <img src="${message.image}" alt="Фото">
                <div class="photo-time-badge">${time}</div>
            </div>`;
        const pc = div.querySelector('.photo-container');
        if (pc) pc.onclick = () => openFullscreenViewer(message.image);
    } else {
        div.innerHTML = `
            <div class="msg-text-content">${escapeHtml(message.text || '')}${editedMark}</div>
            <div class="msg-meta">${time}</div>`;
    }

    if (isSent) initMessageLongPress(div, message.id);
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

    if (connection.state !== signalR.HubConnectionState.Connected) {
        showToast("Нет соединения, попробуйте ещё раз");
        return;
    }

    input.value = '';
    input.style.height = 'auto';
    attachedChatPhotos = [];
    renderAttachedPhotos();
    checkChatInput();

    const uid = parseInt(currentUser.id);

    try {
        if (text) await connection.invoke("SendMessage", chatId, uid, text, null);
        for (const src of photos) {
            await connection.invoke("SendMessage", chatId, uid, "", src);
        }
    } catch (err) {
        console.error("Send error:", err);
        showToast("Не удалось отправить сообщение");
    }
}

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

function initMessageLongPress(msgElement, msgId) {
    msgElement.addEventListener('contextmenu', e => e.preventDefault());

    let timer = null;
    const start = () => {
        if (document.querySelector('.edit-textarea')) return;
        timer = setTimeout(() => {
            if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
            showMessageActions(msgId);
        }, 500);
    };
    const end = () => { if (timer) { clearTimeout(timer); timer = null; } };

    msgElement.addEventListener('touchstart', start, { passive: true });
    msgElement.addEventListener('mousedown', start);
    msgElement.addEventListener('touchend', end);
    msgElement.addEventListener('mouseup', end);
    msgElement.addEventListener('touchmove', end);
}

function showMessageActions(msgId) {
    selectedMessageId = msgId;
    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');
    if (overlay) overlay.classList.add('active');
    if (widget) widget.classList.add('active');
}

function closeMessageActions() {
    selectedMessageId = null;
    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');
    if (overlay) overlay.classList.remove('active');
    if (widget) widget.classList.remove('active');
}

function deleteSelectedMessage() {
    if (!selectedMessageId) return;
    closeMessageActions();
}

function startEditMessage() {
    if (!selectedMessageId) return;
    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;

    const chatId = parseInt(chatScreen.dataset.chatId);
    const msgDiv = document.querySelector(`.chat-message[data-msg-id="${selectedMessageId}"]`);
    if (!msgDiv) { closeMessageActions(); return; }

    const contentDiv = msgDiv.querySelector('.msg-text-content');
    if (!contentDiv) { closeMessageActions(); return; }

    contentDiv.innerHTML = `<textarea class="edit-textarea" id="editArea">${escapeHtml(contentDiv.innerText)}</textarea><button class="edit-confirm-btn" onclick="confirmEdit('${chatId}', '${selectedMessageId}')">Сохранить</button>`;

    const ta = document.getElementById('editArea');
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }

    const widget = document.getElementById('msgActionWidget');
    if (widget) widget.classList.remove('active');
}

function confirmEdit(chatId, msgId) {
    const el = document.getElementById('editArea');
    if (!el || !el.value.trim()) return;
    closeMessageActions();
}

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

Object.assign(window, {
    initSignalR,
    syncMyProfile,
    registerPresence,
    fetchChatsFromServer,
    renderMessagesList,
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
    formatLastSeen,
    renderChatHeader,
    avatarMarkup,
    toMs,
    parseServerDate,
    stableSortByTime,
    ensureFeedDirection
});