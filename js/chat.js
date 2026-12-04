// js/chat.js
// Все переменные состояния (longPressTimer, selectedMessageId и др.) объявлены в core.js

// Хранилище прикрепленных фото для текущего чата
let attachedChatPhotos = []; 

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
    if (!chatScreen) {
        console.error('[openChat] #chatScreen не найден!');
        return;
    }

    const nameEl = document.getElementById('chatHeaderName');
    if (nameEl) nameEl.textContent = chat.sellerName || 'Пользователь';

    const avatarEl = document.getElementById('chatHeaderAvatar');
    if (avatarEl) {
        if (chat.sellerPhoto) {
            avatarEl.innerHTML = `<img src="${chat.sellerPhoto}" alt="" onclick="event.stopPropagation(); openFullscreenViewer(this.src)">`;
        } else {
            avatarEl.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#ddd;color:#555;font-size:16px;">👤</div>`;
        }
    }

    chatScreen.dataset.chatId = chat.id;
    navigateTo('chat');
    updateChatHeaderStatus(chat);

    // Сбрасываем счетчик непрочитанных
    const chats = loadChats();
    const chatIdx = chats.findIndex(c => c.id === chat.id);
    if (chatIdx !== -1) { 
        chats[chatIdx].unreadCount = 0; 
        saveChats(chats); 
        renderMessages(); 
    }

    renderChatMessages(chat);
    
    // Сброс превью фото при открытии чата
    attachedChatPhotos = [];
    renderAttachedPhotos();
    checkChatInput();

    // Прокрутка вниз
    setTimeout(() => { 
        const msgContainer = document.getElementById('chatMessages');
        if (msgContainer) msgContainer.scrollTop = 0; 
    }, 100);
}

function openOtherProfileFromChat() {
    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;
    
    const chatId = chatScreen.dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);
    if (chat) {
        navigateTo('otherProfile', { 
            userId: chat.sellerId, 
            userName: chat.sellerName, 
            userUsername: chat.sellerUsername,
            userPhoto: chat.sellerPhoto 
        });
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

    if (!container) return;

    container.innerHTML = '';
    if (overlay) container.appendChild(overlay);
    if (widget) container.appendChild(widget);

    if (chat.messages.length === 0) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'empty-state';
        emptyDiv.style.position = 'relative';
        emptyDiv.style.transform = 'none';
        emptyDiv.style.marginTop = '200px';
        emptyDiv.style.textAlign = 'center';
        emptyDiv.style.color = 'var(--text-secondary)';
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

// Проверка состояния кнопки отправки
function checkChatInput() {
    const input = document.getElementById('chatInput');
    const btn = document.getElementById('chatSendBtn');
    if (!input || !btn) return;

    const hasText = input.value.trim().length > 0;
    const hasPhotos = attachedChatPhotos.length > 0;

    if (hasText || hasPhotos) {
        btn.classList.add('active');
    } else {
        btn.classList.remove('active');
    }
    
    // Авто-высота textarea
    input.style.height = 'auto';
    input.style.height = (input.scrollHeight) + 'px';
}

// Обработка выбора файлов
function handleChatPhotoSelect(event) {
    const files = Array.from(event.target.files);
    if (!files || files.length === 0) return;

    let processed = 0;
    files.forEach(file => {
        compressImage(file, (dataUrl) => {
            attachedChatPhotos.push(dataUrl);
            processed++;
            if (processed === files.length) {
                renderAttachedPhotos();
                checkChatInput();
            }
        });
    });
    event.target.value = '';
}

// Отрисовка превью фото
function renderAttachedPhotos() {
    const container = document.getElementById('attachedPhotosContainer');
    if (!container) return;

    if (attachedChatPhotos.length === 0) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    container.style.display = 'flex';
    container.innerHTML = '';

    attachedChatPhotos.forEach((src, index) => {
        const item = document.createElement('div');
        item.className = 'attached-photo-item';
        item.innerHTML = `
            <img src="${src}" alt="Preview">
            <button class="remove-attached-btn" onclick="removeAttachedPhoto(${index})">
                <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
        `;
        container.appendChild(item);
    });
}

// Удаление одного фото из превью
function removeAttachedPhoto(index) {
    attachedChatPhotos.splice(index, 1);
    renderAttachedPhotos();
    checkChatInput();
}

// Обновленная функция отправки сообщения
function sendMessage() {
    const input = document.getElementById('chatInput');
    if (!input) return;
    
    const text = input.value.trim();
    const hasPhotos = attachedChatPhotos.length > 0;

    if (!text && !hasPhotos) return;

    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;

    const chatId = chatScreen.dataset.chatId;
    const chats = loadChats();
    const chat = chats.find(c => c.id === chatId);

    if (chat) {
        // 1. Отправляем текст
        if (text) {
            chat.messages.push({
                id: 'msg_' + Date.now(),
                senderId: currentUser.id,
                text: text,
                image: null,
                timestamp: Date.now(),
                status: 'read'
            });
        }

        // 2. Отправляем фото
        if (hasPhotos) {
            attachedChatPhotos.forEach(src => {
                chat.messages.push({
                    id: 'msg_' + Date.now() + Math.random(),
                    senderId: currentUser.id,
                    text: '',
                    image: src,
                    timestamp: Date.now() + 1,
                    status: 'read'
                });
            });
        }

        chat.updatedAt = Date.now();
        chat.lastActive = Date.now();
        saveChats(chats);

        // Очистка формы
        input.value = '';
        input.style.height = 'auto';
        attachedChatPhotos = [];
        renderAttachedPhotos();
        checkChatInput();

        renderChatMessages(chat);
        updateChatHeaderStatus(chat);
        
        setTimeout(() => { 
            const msgContainer = document.getElementById('chatMessages');
            if (msgContainer) msgContainer.scrollTop = 0; 
        }, 50);
        
        renderMessages();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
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
    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;

    const chatId = chatScreen.dataset.chatId;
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
    const chatScreen = document.getElementById('chatScreen');
    if (!chatScreen) return;

    const chatId = chatScreen.dataset.chatId;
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
    if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
    
    const widget = document.getElementById('msgActionWidget');
    if (widget) widget.classList.remove('active');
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
// EXPORT
// ============================================================

window.closeMessageActions = closeMessageActions;
window.startEditMessage = startEditMessage;
window.deleteSelectedMessage = deleteSelectedMessage;
window.confirmEdit = confirmEdit;

Object.assign(window, {
    formatLastSeen, updateChatHeaderStatus,
    openChat, openOtherProfileFromChat,
    renderMessages, deleteChat, initChatSwipe,
    renderChatMessages, handleChatPhotoSelect, sendMessage,
    initMessageLongPress, showMessageActions, closeMessageActions,
    deleteSelectedMessage, startEditMessage, confirmEdit,
    checkChatInput, renderAttachedPhotos, removeAttachedPhoto
});