// js/core.js
// Базовый слой: Telegram SDK, идентификация, состояние, хранилище, утилиты.
// Загружается ПЕРВЫМ.

// ============================================================
// TELEGRAM SDK
// ============================================================

const tg = window.Telegram?.WebApp || {
    initDataUnsafe: {},
    ready: () => {},
    expand: () => {},
    BackButton: { show() {}, hide() {}, onClick() {} },
    HapticFeedback: null,
    setHeaderColor: () => {},
    setBackgroundColor: () => {},
    setBottomBarColor: () => {},
    themeParams: {},
    colorScheme: 'light'
};

try { tg.ready(); tg.expand(); } catch (e) {}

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
    // 1. ID из ссылки ?guest=123456789 — переживает очистку кэша
    try {
        const fromUrl = new URLSearchParams(window.location.search).get('guest');
        if (fromUrl && /^\d+$/.test(fromUrl)) {
            safeSet('swapka_guest_id', fromUrl);
            return parseInt(fromUrl, 10);
        }
    } catch (e) {}

    // 2. сохранённый ID
    let id = safeGet('swapka_guest_id');

    // 3. генерируем один раз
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

        return {
            id: tgUser.id,
            firstName: fullName || tgUser.username || `User ${tgUser.id}`,
            lastName: tgUser.last_name || '',
            username: tgUser.username || '',
            photoUrl: localAvatar || tgUser.photo_url || '',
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
// ГЛОБАЛЬНОЕ СОСТОЯНИЕ (объявляется только здесь)
// ============================================================

var adsCache = [];
var selectedPhotos = [];
var editingAdId = null;
var currentCarouselIndex = 0;
var selectedMessageId = null;
var longPressTimer = null;

// navStack объявлен в navigation.js — здесь не дублируем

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
// ХРАНИЛИЩЕ: ЛОКАЛЬНЫЕ ЧАТЫ (legacy, сервер теперь главный)
// Оставлено для совместимости со старыми вызовами.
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

// Сжатие изображения в base64 JPEG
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
// ПРОКСИ АВАТАРОК
// Если photo — это URL от Telegram CDN, пропускаем через сервер.
// Сервер скачает картинку и отдаст как binary, обходя CORS/таймауты.
// ============================================================

function getAvatarSrc(photo) {
    if (!photo) return null;
    // Уже base64 — возвращаем как есть
    if (photo.startsWith('data:')) return photo;
    // URL от Telegram — проксируем
    if (photo.includes('telesco.pe') || photo.includes('telegram.org') || photo.includes('t.me')) {
        return `/api/users/avatar?url=${encodeURIComponent(photo)}`;
    }
    // Любой другой URL — возвращаем как есть
    return photo;
}

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    tg,
    currentUser,
    isAdmin,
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
    getAvatarSrc
});