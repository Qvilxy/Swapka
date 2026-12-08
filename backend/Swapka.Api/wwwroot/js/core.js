// js/core.js
// Базовый слой: Telegram SDK, идентификация, состояние, хранилище, утилиты.

// ============================================================
// TELEGRAM SDK
// ============================================================

const tg = window.Telegram?.WebApp || {
    initDataUnsafe: {},
    initData: '',
    version: '6.0',
    platform: 'unknown',
    ready: () => {},
    expand: () => {},
    close: () => {},
    requestFullscreen: undefined,
    exitFullscreen: undefined,
    isFullscreen: false,
    disableVerticalSwipes: undefined,
    enableVerticalSwipes: undefined,
    isVersionAtLeast: () => false,
    onEvent: () => {},
    offEvent: () => {},
    BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
    HapticFeedback: null,
    setHeaderColor: () => {},
    setBackgroundColor: () => {},
    setBottomBarColor: () => {},
    themeParams: {},
    colorScheme: 'light',
    sendData: function() {}
};

// ============================================================
// ПОЛНЫЙ ЭКРАН (только если поддерживается)
// ============================================================

let _fsRequested = false;

function forceFullscreen() {
    if (_fsRequested) return;

    try { tg.ready(); } catch (e) {}
    try { tg.expand(); } catch (e) {}

    // requestFullscreen только для Bot API 8.0+
    try {
        if (tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
            if (typeof tg.requestFullscreen === 'function' && tg.isFullscreen !== true) {
                tg.requestFullscreen();
                _fsRequested = true;
            }
        }
    } catch (e) {}

    // disableVerticalSwipes только для 7.0+
    try {
        if (tg.isVersionAtLeast && tg.isVersionAtLeast('7.0')) {
            if (typeof tg.disableVerticalSwipes === 'function') {
                tg.disableVerticalSwipes();
            }
        }
    } catch (e) {}
}

forceFullscreen();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', forceFullscreen);
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        _fsRequested = false;
        forceFullscreen();
    }
});

try {
    if (tg.onEvent && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
        tg.onEvent('fullscreenChanged', () => {
            try {
                if (tg.isFullscreen === false) {
                    _fsRequested = false;
                    setTimeout(forceFullscreen, 120);
                }
            } catch (e) {}
        });
    }
} catch (e) {}

// ============================================================
// ИДЕНТИФИКАЦИЯ
// ============================================================

function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}

function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
}

function getOrCreateGuestId() {
    try {
        const fromUrl = new URLSearchParams(window.location.search).get('guest');
        if (fromUrl && /^\d+$/.test(fromUrl)) {
            safeSet('swapka_guest_id', fromUrl);
            return parseInt(fromUrl, 10);
        }
    } catch (e) {}

    let id = safeGet('swapka_guest_id');

    if (!id || !/^\d+$/.test(id)) {
        id = String(Date.now()).slice(-9);
        safeSet('swapka_guest_id', id);
    }

    return parseInt(id, 10);
}

function resolveCurrentUser() {
    const tgUser = tg.initDataUnsafe?.user;

    if (tgUser && tgUser.id) {
        const fullName = [tgUser.first_name, tgUser.last_name]
            .filter(Boolean).join(' ').trim();

        const localAvatar = safeGet('swapka_avatar_' + tgUser.id);
        const tgPhoto = tgUser.photo_url || '';

        return {
            id: tgUser.id,
            firstName: fullName || tgUser.username || `User ${tgUser.id}`,
            lastName: tgUser.last_name || '',
            username: tgUser.username || '',
            photoUrl: localAvatar || tgPhoto,
            isGuest: false
        };
    }

    const guestId = getOrCreateGuestId();
    const savedName = safeGet('swapka_guest_name');
    const savedPhoto = safeGet('swapka_avatar_' + guestId) || '';

    return {
        id: guestId,
        firstName: savedName || `Гость ${guestId}`,
        lastName: '',
        username: '',
        photoUrl: savedPhoto,
        isGuest: true
    };
}

var currentUser = resolveCurrentUser();
var isAdmin = false;

// ============================================================
// ГЛОБАЛЬНОЕ СОСТОЯНИЕ
// ============================================================

var adsCache = [];
var selectedPhotos = [];
var editingAdId = null;
var currentCarouselIndex = 0;
var selectedMessageId = null;
var longPressTimer = null;

// navStack объявлен в navigation.js

// ============================================================
// ХРАНИЛИЩЕ: ИЗБРАННОЕ
// ============================================================

function loadFavorites() {
    try {
        const raw = safeGet('swapka_favorites');
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.map(String) : [];
    } catch (e) {
        return [];
    }
}

function saveFavorites(list) {
    safeSet('swapka_favorites', JSON.stringify((list || []).map(String)));
}

// ============================================================
// ХРАНИЛИЩЕ: ЛОКАЛЬНЫЕ ЧАТЫ (legacy)
// ============================================================

function loadChats() {
    try {
        const raw = safeGet('swapka_chats');
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) {
        return [];
    }
}

function saveChats(list) {
    safeSet('swapka_chats', JSON.stringify(list || []));
}

// ============================================================
// ХРАНИЛИЩЕ: ТЕМА
// ============================================================

function loadTheme() {
    return safeGet('swapka_theme') === 'dark' ? 'dark' : 'light';
}

function saveTheme(theme) {
    safeSet('swapka_theme', theme);
}

// ============================================================
// УТИЛИТЫ
// ============================================================

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(message) {
    let toast = document.getElementById('toastNotification');

    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toastNotification';
        toast.className = 'toast-notification';
        document.body.appendChild(toast);
    }

    toast.innerHTML = `<span class="toast-icon">✓</span><span>${escapeHtml(message)}</span>`;
    toast.classList.add('visible');

    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
        toast.classList.remove('visible');
    }, 2200);
}

function compressImage(file, callback, maxSize = 1280, quality = 0.8) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (e) => {
        const img = new Image();

        img.onload = () => {
            let w = img.width;
            let h = img.height;

            if (w > maxSize || h > maxSize) {
                const k = Math.min(maxSize / w, maxSize / h);
                w = Math.round(w * k);
                h = Math.round(h * k);
            }

            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);

            try {
                callback(canvas.toDataURL('image/jpeg', quality));
            } catch (err) {
                console.error('compressImage encode error:', err);
                showToast('Не удалось обработать изображение');
            }
        };

        img.onerror = () => showToast('Не удалось прочитать изображение');
        img.src = e.target.result;
    };

    reader.onerror = () => showToast('Ошибка чтения файла');
    reader.readAsDataURL(file);
}

function formatPrice(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return String(raw || '');
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

function formatDateShort(value) {
    if (!value) return '';
    let s = String(value);
    if (!/Z$|[+-]\d{2}:?\d{2}$/.test(s)) s += 'Z';
    const d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function debounce(fn, delay = 250) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

// ============================================================
// АВАТАРКИ
// ============================================================

var avatarCache = {};

function getAvatarSrc(photo) {
    if (!photo || typeof photo !== 'string') return null;

    const p = photo.trim();
    if (!p) return null;

    if (p.startsWith('data:')) return p;

    if (p.includes('telesco.pe') || p.includes('telegram.org') || p.includes('t.me')) {
        return `/api/users/avatar?url=${encodeURIComponent(p)}`;
    }

    if (p.startsWith('http://') || p.startsWith('https://') || p.startsWith('/')) {
        return p;
    }

    return null;
}

function avatarLetterHtml(name) {
    const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
    return `<div class="avatar-letter">${escapeHtml(letter)}</div>`;
}

function renderAvatar(el, name, photo, cacheKey) {
    if (!el) return;

    const key = cacheKey ? String(cacheKey) : null;
    let src = getAvatarSrc(photo);

    if (!src && key && avatarCache[key]) {
        src = avatarCache[key];
    }

    if (!src) {
        el.innerHTML = avatarLetterHtml(name);
        return;
    }

    const existing = el.querySelector('img');
    if (existing && existing.getAttribute('src') === src && existing.complete && existing.naturalWidth > 0) {
        return;
    }

    const img = new Image();
    img.alt = '';
    img.src = src;

    img.onload = () => {
        el.innerHTML = '';
        el.appendChild(img);
        if (key) avatarCache[key] = src;
    };

    img.onerror = () => {
        if (key && avatarCache[key] && avatarCache[key] !== src) {
            const fallback = new Image();
            fallback.src = avatarCache[key];
            fallback.onload = () => {
                el.innerHTML = '';
                el.appendChild(fallback);
            };
            fallback.onerror = () => { el.innerHTML = avatarLetterHtml(name); };
            return;
        }
        el.innerHTML = avatarLetterHtml(name);
    };

    if (!existing) {
        el.innerHTML = avatarLetterHtml(name);
    }
}

// ============================================================
// АВТОПРИВЯЗКА К TELEGRAM-БОТУ
// ============================================================

function linkTelegramBot() {
    if (!currentUser || !currentUser.id || currentUser.isGuest) return;
    if (!tg.initDataUnsafe?.user) return;

    const linkedKey = 'swapka_tg_linked_' + currentUser.id;
    if (safeGet(linkedKey) === '1') return;

    fetch('/api/users/link-telegram-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            userId: currentUser.id,
            initData: tg.initData || ''
        })
    })
    .then(r => {
        if (r.ok) {
            safeSet(linkedKey, '1');
            console.log('[Swapka] Bot linked via API');
        }
    })
    .catch(e => console.warn('Bot link failed:', e));
}

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    tg,
    currentUser,
    isAdmin,
    forceFullscreen,
    safeGet,
    safeSet,
    getOrCreateGuestId,
    resolveCurrentUser,
    loadFavorites,
    saveFavorites,
    loadChats,
    saveChats,
    loadTheme,
    saveTheme,
    escapeHtml,
    showToast,
    compressImage,
    formatPrice,
    formatDateShort,
    debounce,
    getAvatarSrc,
    renderAvatar,
    avatarCache,
    avatarLetterHtml,
    linkTelegramBot
});