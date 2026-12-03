// js/core.js

// --- SAFE TELEGRAM WRAPPER (работает и вне Telegram) ---
var tg = (function () {
    const real = window.Telegram && window.Telegram.WebApp;
    const noop = function () {};
    const stubButton = { show: noop, hide: noop, onClick: noop, offClick: noop };

    if (!real) {
        return {
            initDataUnsafe: {}, colorScheme: 'light',
            ready: noop, expand: noop, close: noop,
            BackButton: stubButton, MainButton: stubButton,
            HapticFeedback: null,
            showAlert: function (m) { alert(m); }
        };
    }

    try { real.ready(); real.expand(); } catch (e) {}

    ['BackButton', 'MainButton'].forEach(function (key) {
        const btn = real[key];
        if (!btn) { real[key] = stubButton; return; }
        ['show', 'hide', 'onClick', 'offClick'].forEach(function (m) {
            const orig = btn[m] ? btn[m].bind(btn) : noop;
            btn[m] = function () { try { orig.apply(null, arguments); } catch (e) {} };
        });
    });

    if (!real.showAlert) real.showAlert = function (m) { alert(m); };
    return real;
})();

// --- CURRENT USER ---
var tgUser = tg.initDataUnsafe && tg.initDataUnsafe.user;
var moderators = ['qvilxy'];
var isAdmin = !!(tgUser && tgUser.username && moderators.includes(tgUser.username.toLowerCase().replace('@', '')));

var currentUser = {
    id: (tgUser && tgUser.id) || 1,
    firstName: (tgUser && tgUser.first_name) || 'Гость',
    lastName: (tgUser && tgUser.last_name) || '',
    username: (tgUser && tgUser.username) || '',
    photoUrl: (tgUser && tgUser.photo_url) || ''
};

// --- ЕДИНСТВЕННОЕ МЕСТО ОБЪЯВЛЕНИЯ СОСТОЯНИЯ ---
var selectedPhotos = [];
var editingAdId = null;
var currentCarouselIndex = 0;
var currentAdForChat = null;
var attachedChatPhoto = null;
var selectedMessageId = null;
var longPressTimer = null;
var currentReviewUserId = null;
var currentReviewRating = 0;
var adsCache = []; 
