// js/chat.js
// Все переменные состояния (longPressTimer, selectedMessageId и др.) объявлены в core.js

// ============================================================
// CHAT CORE
// ============================================================

function formatLastSeen(lastActiveTimestamp) {
    if (!lastActiveTimestamp) return 'Был(а) недавно';
    const now = Date.now();
    const diff = now - lastActiveTimestamp;

    if (diff < 5 * 60 * 1000) return 'В сети';

    const minutes = Math.floor(diff / (60 * 1000));
    const hours = Math.floor(diff / (60 * 60 * 1000));

    if (minutes < 60) return `Был(а) ${minutes} мин. назад`;
    else if (hours < 24) return `Был(а) ${hours} ч. назад`;
    else return `Был(а) ${Math.floor(hours / 24)} дн. назад`;
}

function updateChatHeaderStatus(chat) {
    const statusEl = document.getElementById('chatHeaderStatus');
    if (!statusEl) return;
    const statusText = formatLastSeen(chat.lastActive);
    statusEl.textContent = statusText;
    statusEl.classList.toggle('online', statusText === 'В сети');
}

function openChat(chat) {
    const chatScreen = document.getElementById('chatScreen');
    document.getElementById('chatHeaderName').textContent = chat.sellerName;

    const avatarEl = document.getElementById('chatHeaderAvatar');
    if (chat.sellerPhoto) {
        avatarEl.innerHTML = `<img src="${chat.sellerPhoto}" alt="" onclick="event.stopPropagation(); openFullscreenViewer(this.src)">`;
    } else {
        avatarEl.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#ddd;color:#555;font-size:16px;">👤</div>`;
    }

    chatScreen.dataset.chatId = chat.id;
    navigateTo('chat');
    updateChatHeaderStatus(chat);

    const chats = loadChats();
    const chatIdx = chats.findIndex(c => c.id === chat.id);
    if (chatIdx !== -1) {
        chats[chatIdx].unreadCount = 0;
        saveChats(chats);
        renderMessages();
    }

    renderChatMessages(chat);
    setTimeout(() => { document.getElementById('chatMessages').scrollTop = 0; }, 100);
}

function openOtherProfileFromChat() {
    const chatScreen = document.getElementById('chatScreen');
    const chatId = chatScreen.dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);
    if (chat) {
        navigateTo('otherProfile', { id: chat.sellerId, name: chat.sellerName, photoUrl: chat.sellerPhoto });
    }
}

// ============================================================
// MESSAGES LIST (SWIPE TO DELETE)
// ============================================================

function renderMessages() {
    const chats = loadChats();
    const container = document.getElementById('messagesList');
    if (!container) return;

    const userChats = chats.filter(c => c.buyerId === currentUser.id);

    // Очищаем список. Надпись "У вас пока нет чатов" создаётся централизованно
    // функцией updateAllEmptyStates() из app.js — по центру страницы, единым стилем.
    container.innerHTML = '';

    if (userChats.length === 0) {
        if (typeof updateAllEmptyStates === 'function') updateAllEmptyStates();
        return;
    }

    userChats.sort((a, b) => b.updatedAt - a.updatedAt);

    userChats.forEach(chat => {
        const lastMessage = chat.messages[chat.messages.length - 1];
        let preview = 'Нет сообщений';
        if (lastMessage) {
            if (lastMessage.image) preview = '📷 Фотография';
            else preview = lastMessage.text;
        }

        const wrapper = document.createElement('div');
        wrapper.className = 'message-item-wrapper';

        const deleteBg = document.createElement('div');
        deleteBg.className = 'message-delete-bg';
        deleteBg.innerHTML = `<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg><span>Удалить</span>`;

        const messageItem = document.createElement('div');
        messageItem.className = 'message-item';

        messageItem.onclick = function () {
            const style = window.getComputedStyle(this);
            const matrix = new WebKitCSSMatrix(style.transform);
            if (matrix.m41 !== 0) {
                this.style.transform = 'translateX(0)';
                const w = this.closest('.message-item-wrapper');
                if (w) {
                    const bg = w.querySelector('.message-delete-bg');
                    const btn = w.querySelector('.message-delete-btn');
                    if (bg) bg.classList.remove('visible');
                    if (btn) btn.classList.remove('visible');
                }
                return;
            }
            openChat(chat);
        };

        const avatarHtml = chat.sellerPhoto
            ? `<div class="message-avatar"><img src="${chat.sellerPhoto}" alt="" onclick="event.stopPropagation(); openFullscreenViewer(this.src)"></div>`
            : '<div class="message-avatar">👤</div>';
        const unreadBadge = chat.unreadCount > 0 ? `<div class="unread-badge">${chat.unreadCount}</div>` : '';

        messageItem.innerHTML = `${avatarHtml}<div class="message-content"><div class="message-name">${escapeHtml(chat.sellerName)}</div><div class="message-preview">${escapeHtml(preview)}</div></div>${unreadBadge}`;

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'message-delete-btn';
        deleteBtn.onclick = (e) => { e.stopPropagation(); deleteChat(chat.id); };

        wrapper.appendChild(deleteBg);
        wrapper.appendChild(messageItem);
        wrapper.appendChild(deleteBtn);
        container.appendChild(wrapper);

        initChatSwipe(messageItem, chat.id);
    });

    if (typeof updateAllEmptyStates === 'function') updateAllEmptyStates();
}

function deleteChat(chatId) {
    if (confirm('Удалить этот чат?')) {
        saveChats(loadChats().filter(c => c.id !== chatId));
        renderMessages();
    }
}

function initChatSwipe(item, chatId) {
    let startX = 0, currentX = 0, isSwiping = false, deleteWidth = 120;

    item.addEventListener('touchstart', (e) => {
        if (selectedMessageId) return;
        document.querySelectorAll('.message-item').forEach(el => {
            if (el !== item) {
                el.style.transform = 'translateX(0)';
                const w = el.closest('.message-item-wrapper');
                if (w) {
                    const bg = w.querySelector('.message-delete-bg');
                    const btn = w.querySelector('.message-delete-btn');
                    if (bg) bg.classList.remove('visible');
                    if (btn) btn.classList.remove('visible');
                }
            }
        });
        startX = e.touches[0].clientX;
        currentX = startX;
        isSwiping = true;
        item.classList.add('swiping');
    }, { passive: true });

    item.addEventListener('touchmove', (e) => {
        if (!isSwiping) return;
        const touchX = e.touches[0].clientX;
        const diff = startX - touchX;
        if (diff > 0) {
            currentX = touchX;
            item.style.transform = `translateX(-${Math.min(diff, deleteWidth)}px)`;
        }
    }, { passive: true });

    item.addEventListener('touchend', (e) => {
        if (!isSwiping) return;
        isSwiping = false;
        item.classList.remove('swiping');
        const diff = startX - currentX;
        const wrapper = item.closest('.message-item-wrapper');
        const deleteBg = wrapper.querySelector('.message-delete-bg');
        const deleteBtn = wrapper.querySelector('.message-delete-btn');

        if (diff > deleteWidth / 2) {
            item.style.transform = `translateX(-${deleteWidth}px)`;
            if (deleteBg) deleteBg.classList.add('visible');
            if (deleteBtn) deleteBtn.classList.add('visible');
        } else {
            item.style.transform = 'translateX(0)';
            if (deleteBg) deleteBg.classList.remove('visible');
            if (deleteBtn) deleteBtn.classList.remove('visible');
        }
    });
}

// ============================================================
// CHAT SCREEN LOGIC
// ============================================================

function renderChatMessages(chat) {
    const container = document.getElementById('chatMessages');
    const overlay = document.getElementById('msgOverlay');
    const widget = document.getElementById('msgActionWidget');

    container.innerHTML = '';
    container.appendChild(overlay);
    container.appendChild(widget);

    if (chat.messages.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'empty-state';
        emptyDiv.style.position = 'relative';
        emptyDiv.style.transform = 'none';
        emptyDiv.style.marginTop = '200px';
        emptyDiv.innerHTML = '<div class="empty-state-text">Напишите свое первое сообщение</div>';
        container.appendChild(emptyDiv);

        const spacer = document.createElement('div');
        spacer.className = 'chat-top-spacer';
        container.appendChild(spacer);
        return;
    }

    [...chat.messages].reverse().forEach(msg => {
        const isSent = msg.senderId === currentUser.id;
        const messageDiv = document.createElement('div');
        const isPhoto = !!msg.image;

        messageDiv.className = `chat-message ${isSent ? 'sent' : 'received'} ${isPhoto ? 'photo-msg' : ''}`;
        messageDiv.dataset.msgId = msg.id;

        const time = new Date(msg.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const editedMark = msg.edited ? ' <span style="opacity:0.6">(ред)</span>' : '';

        if (isPhoto) {
            const checksHtml = getCheckmarksSVG(msg.status || 'read', isSent);
            messageDiv.innerHTML = `
            <div class="photo-container">
                <img src="${msg.image}" alt="Photo">
                <div class="photo-time-badge">
                    ${time} ${checksHtml}
                </div>
            </div>`;

            const photoContainer = messageDiv.querySelector('.photo-container');
            photoContainer.onclick = () => openFullscreenViewer(msg.image);
        } else {
            const checksHtml = getCheckmarksSVG(msg.status || 'read', isSent);
            messageDiv.innerHTML = `
            <div class="msg-text-content">${escapeHtml(msg.text)}${editedMark}</div>
            <div class="msg-meta">
                ${time}
                <span class="msg-checks">${checksHtml}</span>
            </div>`;
        }

        container.appendChild(messageDiv);
        if (isSent) initMessageLongPress(messageDiv, msg.id);
    });

    const spacer = document.createElement('div');
    spacer.className = 'chat-top-spacer';
    container.appendChild(spacer);
}

function handleChatPhotoSelect(event) {
    const files = Array.from(event.target.files);
    if (!files || files.length === 0) return;

    let processedCount = 0;
    files.forEach(file => {
        compressImage(file, (dataUrl) => {
            sendPhotoMessage(dataUrl);
            processedCount++;
        });
    });
    event.target.value = '';
}

function sendPhotoMessage(dataUrl) {
    const chatScreen = document.getElementById('chatScreen');
    const chatId = chatScreen.dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);

    if (chat) {
        chat.messages.push({
            id: 'msg_' + Date.now() + Math.random(),
            senderId: currentUser.id,
            text: '',
            image: dataUrl,
            timestamp: Date.now(),
            status: 'read'
        });
        chat.updatedAt = Date.now();
        chat.lastActive = Date.now();
        saveChats(chats);
        renderChatMessages(chat);
        setTimeout(() => { document.getElementById('chatMessages').scrollTop = 0; }, 50);
        renderMessages();
    }
}

function sendMessage() {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;

    const chatScreen = document.getElementById('chatScreen');
    const chatId = chatScreen.dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);

    if (chat) {
        chat.messages.push({
            id: 'msg_' + Date.now(),
            senderId: currentUser.id,
            text: text,
            image: null,
            timestamp: Date.now(),
            status: 'read'
        });
        chat.updatedAt = Date.now();
        chat.lastActive = Date.now();
        saveChats(chats);
        input.value = '';
        renderChatMessages(chat);
        updateChatHeaderStatus(chat);
        setTimeout(() => { document.getElementById('chatMessages').scrollTop = 0; }, 50);
        renderMessages();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('keypress', function (e) {
            if (e.key === 'Enter') sendMessage();
        });
    }
});

// ============================================================
// MESSAGE ACTIONS (LONG PRESS)
// ============================================================

function initMessageLongPress(msgElement, msgId) {
    msgElement.addEventListener('contextmenu', e => e.preventDefault());

    const startHandler = () => {
        if (!document.querySelector('.edit-textarea')) {
            longPressTimer = setTimeout(() => {
                if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
                showMessageActions(msgId);
            }, 500);
        }
    };

    const endHandler = () => {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    };

    msgElement.addEventListener('touchstart', startHandler, { passive: true });
    msgElement.addEventListener('mousedown', startHandler);
    msgElement.addEventListener('touchend', endHandler);
    msgElement.addEventListener('mouseup', endHandler);
    msgElement.addEventListener('touchmove', endHandler);
}

function showMessageActions(msgId) {
    selectedMessageId = msgId;
    document.getElementById('msgOverlay').classList.add('active');
    document.getElementById('msgActionWidget').classList.add('active');
}

function closeMessageActions() {
    selectedMessageId = null;
    document.getElementById('msgOverlay').classList.remove('active');
    document.getElementById('msgActionWidget').classList.remove('active');
}

function deleteSelectedMessage() {
    if (!selectedMessageId) return;
    const chatId = document.getElementById('chatScreen').dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);
    if (chat) {
        chat.messages = chat.messages.filter(m => m.id !== selectedMessageId);
        saveChats(chats);
        renderChatMessages(chat);
        closeMessageActions();
    }
}

function startEditMessage() {
    if (!selectedMessageId) return;
    const chatId = document.getElementById('chatScreen').dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);
    const msg = chat ? chat.messages.find(m => m.id === selectedMessageId) : null;

    if (!msg) return;

    const msgDiv = document.querySelector(`.chat-message[data-msg-id="${selectedMessageId}"]`);
    if (!msgDiv) { closeMessageActions(); return; }

    const contentDiv = msgDiv.querySelector('.msg-text-content');
    if (!contentDiv) { closeMessageActions(); return; }

    contentDiv.innerHTML = `<textarea class="edit-textarea" id="editArea">${escapeHtml(msg.text)}</textarea><button class="edit-confirm-btn" onclick="confirmEdit('${chatId}', '${selectedMessageId}')">Сохранить</button>`;

    const textarea = document.getElementById('editArea');
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    document.getElementById('msgActionWidget').classList.remove('active');
}

function confirmEdit(chatId, msgId) {
    const newText = document.getElementById('editArea').value.trim();
    if (!newText) return;

    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);
    const msg = chat ? chat.messages.find(m => m.id === msgId) : null;

    if (msg) {
        msg.text = newText;
        msg.edited = true;
        saveChats(chats);
        renderChatMessages(chat);
        closeMessageActions();
    }
}

// ============================================================
// EXPORT (глобальные функции для HTML onclick)
// ============================================================

window.closeMessageActions = closeMessageActions;
window.startEditMessage = startEditMessage;
window.deleteSelectedMessage = deleteSelectedMessage;
window.confirmEdit = confirmEdit;

Object.assign(window, {
    formatLastSeen, updateChatHeaderStatus,
    openChat, openOtherProfileFromChat,
    renderMessages, deleteChat, initChatSwipe,
    renderChatMessages, handleChatPhotoSelect, sendPhotoMessage, sendMessage,
    initMessageLongPress, showMessageActions, closeMessageActions,
    deleteSelectedMessage, startEditMessage, confirmEdit
});