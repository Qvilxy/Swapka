// js/app.js
// tg, currentUser и всё состояние объявлены в core.js

// ============================================================
// COMPONENT LOADER
// ============================================================

async function loadComponent(selector, url) {
    const container = document.querySelector(selector);
    if (!container) {
        console.warn(`Контейнер ${selector} не найден`);
        return;
    }
    try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`${url} -> ${response.status}`);
        container.innerHTML = await response.text();
    } catch (error) {
        console.error('Ошибка загрузки компонента:', error);
    }
}

async function appendComponent(selector, url) {
    const container = document.querySelector(selector);
    if (!container) {
        console.warn(`Контейнер ${selector} не найден`);
        return;
    }
    try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`${url} -> ${response.status}`);
        container.insertAdjacentHTML('beforeend', await response.text());
    } catch (error) {
        console.error('Ошибка загрузки компонента:', error);
    }
}

// ============================================================
// HELPERS
// ============================================================

function setRandomSearchPlaceholder() {
    const input = document.getElementById('searchInput');
    if (!input) return;
    const variants = ['Привет', 'Что ищем сегодня?', 'Сваааааааааааааааааааааааааааапка', 'Футболка там или топор?'];
    input.placeholder = variants[Math.floor(Math.random() * variants.length)];
}

function navigateToFavorites() {
    navigateTo('favorites');
}

function toggleNavBar(show) {
    const nav = document.getElementById('bottomNav') || document.getElementById('nav-container');
    if (!nav) return;
    if (show) nav.classList.remove('hidden');
    else nav.classList.add('hidden');
}

// ============================================================
// ЦЕНТРИРОВАННЫЕ ПУСТЫЕ СОСТОЯНИЯ
// ============================================================

function setCenteredEmpty(pageId, text, isEmpty) {
    const page = document.getElementById(pageId);
    if (!page) return;

    page.querySelectorAll('.centered-empty').forEach(el => el.remove());

    if (!isEmpty) return;

    const el = document.createElement('div');
    el.className = 'centered-empty';
    el.textContent = text;
    page.appendChild(el);
}

function updateAllEmptyStates() {
    const homeGrid = document.getElementById('adsGrid');
    setCenteredEmpty('pageHome', 'Пока нет объявлений',
        !homeGrid || homeGrid.children.length === 0);

    const favGrid = document.getElementById('favGrid');
    setCenteredEmpty('pageFavorites', 'У вас пока нет избранных',
        !favGrid || favGrid.children.length === 0);

    const myGrid = document.getElementById('myAdsGrid');
    setCenteredEmpty('pageProfile', 'У вас пока нет объявлений',
        !myGrid || myGrid.children.length === 0);

    const msgList = document.getElementById('messagesList');
    setCenteredEmpty('pageMessages', 'У вас пока нет чатов',
        !msgList || msgList.children.length === 0);
}

// ============================================================
// FULLSCREEN VIEWER
// ============================================================

function openFullscreenViewer(src) {
    if (!src) return;
    const viewer = document.getElementById('fullscreenViewer');
    const img = document.getElementById('fullscreenImg');
    if (!viewer || !img) return;
    img.src = src;
    viewer.classList.add('active');
    try { tg.BackButton.show(); } catch (e) {}
}

function closeFullscreenViewer() {
    const viewer = document.getElementById('fullscreenViewer');
    if (!viewer) return;
    viewer.classList.remove('active');
    const img = document.getElementById('fullscreenImg');
    if (img) img.src = '';
    updateTelegramBackButton();
}

// ============================================================
// DETAIL SWIPE
// ============================================================

function initDetailSwipeToClose() {
    const modal = document.getElementById('detailModal');
    if (!modal) return;

    let startY = 0;
    let dragging = false;

    modal.addEventListener('touchstart', (e) => {
        if (modal.scrollTop === 0 && e.touches[0].clientY < 120) {
            startY = e.touches[0].clientY;
            dragging = true;
            modal.style.transition = 'none';
        }
    }, { passive: true });

    modal.addEventListener('touchmove', (e) => {
        if (!dragging) return;
        const diff = e.touches[0].clientY - startY;
        if (diff > 0) modal.style.transform = `translateY(${diff}px)`;
    }, { passive: true });

    modal.addEventListener('touchend', (e) => {
        if (!dragging) return;
        dragging = false;
        modal.style.transition = 'transform 0.3s ease';
        const diff = e.changedTouches[0].clientY - startY;
        if (diff > 100) {
            modal.style.transform = 'translateY(100%)';
            setTimeout(() => { goBack(); modal.style.transform = ''; }, 300);
        } else {
            modal.style.transform = 'translateY(0)';
        }
    }, { passive: true });
}

// ============================================================
// DEEP LINK — ?chat=, ?ad=, ?screen=, start_param
// ============================================================

async function handleDeepLink() {
    const params = new URLSearchParams(window.location.search);

    // Telegram передаёт startapp через initDataUnsafe.start_param
    let startParam = null;
    try {
        startParam = tg.initDataUnsafe?.start_param || null;
    } catch (e) {}

    let chatId = params.get('chat');
    let profileId = null;
    let adIdFromParam = null;

    if (startParam) {
        if (startParam.startsWith('chat_')) {
            chatId = startParam.replace('chat_', '');
        } else if (startParam.startsWith('profile_')) {
            profileId = startParam.replace('profile_', '');
        } else if (startParam.startsWith('ad_')) {
            adIdFromParam = startParam.replace('ad_', '');
        } else if (/^\d+$/.test(startParam)) {
            chatId = startParam;
        }
    }

    // ---------- Открыть чат ----------
    if (chatId && Number.isFinite(parseInt(chatId))) {
        try {
            const res = await fetch(`/api/chats/${chatId}/meta`);
            if (!res.ok) return;
            const meta = await res.json();

            const otherId = Number(meta.buyerId) === Number(currentUser.id)
                ? meta.sellerId : meta.buyerId;

            const peerRes = await fetch(`/api/users/${otherId}`);
            const peer = peerRes.ok ? await peerRes.json() : {};

            await openChatFromServer(
                { id: meta.id, otherUserId: otherId },
                {
                    id: otherId,
                    name: peer.name || 'Пользователь',
                    username: peer.username || '',
                    photo: peer.photo || '',
                    lastSeen: peer.lastSeen,
                    isOnline: peer.isOnline || false
                }
            );
        } catch (e) {
            console.warn('Deep link chat failed:', e);
        }
        return;
    }

    // ---------- Профиль из start_param ----------
    if (profileId) {
        try {
            const res = await fetch(`/api/users/${profileId}`);
            if (res.ok) {
                const u = await res.json();
                navigateTo('otherProfile', {
                    userId: u.id,
                    userName: u.name,
                    userUsername: u.username,
                    userPhoto: u.photo
                });
            }
        } catch (e) {
            console.warn('Deep link profile (start_param) failed:', e);
        }
        return;
    }

    // ---------- Объявление из start_param ----------
    if (adIdFromParam) {
        try {
            const ads = await refreshAdsCache();
            const ad = ads.find(a => String(a.id) === String(adIdFromParam));
            if (ad) {
                window.currentAdData = ad;
                renderDetailModalContent(ad);
                navigateTo('detail');
            }
        } catch (e) {
            console.warn('Deep link ad (start_param) failed:', e);
        }
        return;
    }

    // ---------- Открыть чужой профиль через ?screen= ----------
    const screen = params.get('screen');
    if (screen === 'otherProfile') {
        const userId = params.get('userId');
        if (userId) {
            try {
                const res = await fetch(`/api/users/${userId}`);
                if (!res.ok) return;
                const u = await res.json();
                navigateTo('otherProfile', {
                    userId: u.id,
                    userName: u.name,
                    userUsername: u.username,
                    userPhoto: u.photo
                });
            } catch (e) {
                console.warn('Deep link profile failed:', e);
            }
        }
        return;
    }

    // ---------- Открыть объявление через ?ad= ----------
    const adId = params.get('ad');
    if (adId) {
        try {
            const ads = await refreshAdsCache();
            const ad = ads.find(a => String(a.id) === String(adId));
            if (ad) {
                window.currentAdData = ad;
                renderDetailModalContent(ad);
                navigateTo('detail');
            }
        } catch (e) {
            console.warn('Deep link ad failed:', e);
        }
    }
}

// ============================================================
// EVENT BINDINGS
// ============================================================

function bindEvents() {
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('#openCreateBtn');
        if (!btn) return;
        e.preventDefault();
        openCreateModal(null);
    });

    const createOverlay = document.getElementById('createModal');
    if (createOverlay) {
        createOverlay.addEventListener('click', (e) => {
            if (e.target === createOverlay) closeCreateModal();
        });
    }

    const reviewsOverlay = document.getElementById('reviewsModal');
    if (reviewsOverlay) {
        reviewsOverlay.addEventListener('click', (e) => {
            if (e.target === reviewsOverlay) closeReviewsModal();
        });
    }

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        let searchTimeout;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => renderAds(e.target.value), 250);
        });
    }

    const viewer = document.getElementById('fullscreenViewer');
    if (viewer) {
        viewer.addEventListener('click', (e) => {
            if (e.target === viewer) closeFullscreenViewer();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const fs = document.getElementById('fullscreenViewer');
        if (fs && fs.classList.contains('active')) { closeFullscreenViewer(); return; }
        const create = document.getElementById('createModal');
        if (create && create.classList.contains('active')) { closeCreateModal(); return; }
        const reviews = document.getElementById('reviewsModal');
        if (reviews && reviews.classList.contains('active')) { closeReviewsModal(); return; }
        goBack();
    });
}

// ============================================================
// INITIALIZATION
// ============================================================

async function initApp() {
    try {
        // Полный экран ещё раз перед загрузкой
        try { forceFullscreen(); } catch (e) {}

        await Promise.all([
            loadComponent('#app-header-container', 'components/header.html'),
            loadComponent('#nav-container', 'components/nav-bar.html')
        ]);
        await loadComponent('#pages-container', 'components/home-page.html');
        await appendComponent('#pages-container', 'components/messages-page.html');
        await appendComponent('#pages-container', 'components/profile-page.html');
        await loadComponent('#modals-container', 'components/modals.html');

        initIndicatorPhysics();
        setupNavigationEvents();
        setupEdgeSwipe();

        try { setupTheme(); } catch (e) { console.warn('Theme error:', e); }
        try { setupProfile(); } catch (e) { console.warn('Profile error:', e); }

        setRandomSearchPlaceholder();
        await renderAds();

        try { updateProfileStars(currentUser.id, 'myProfileStars'); } catch (e) {}

        try {
            if (typeof fetchChatsFromServer === 'function') fetchChatsFromServer();
        } catch (e) { console.warn('Chats render error:', e); }

        updateAllEmptyStates();

        if (isAdmin) {
            const adminTab = document.getElementById('navAdmin');
            if (adminTab) adminTab.style.display = 'flex';
        }

        navStack.length = 0;
        navStack.push('home');
        updateTelegramBackButton();

        initSwipeDownToClose('createModal', 'createModalContent', closeCreateModal);
        initSwipeDownToClose('reviewsModal', 'reviewsWrapper', closeReviewsModal);
        initDetailSwipeToClose();

        bindEvents();
        wrapRenderFunctions();

        // Автопривязка к боту (через API, НЕ sendData)
        setTimeout(() => {
            try { linkTelegramBot(); } catch (e) { console.warn('Bot link error:', e); }
        }, 2000);

        // Deep links
        setTimeout(() => {
            try { handleDeepLink(); } catch (e) { console.warn('Deep link error:', e); }
        }, 600);

        // Финальный fullscreen после полной загрузки
        try { forceFullscreen(); } catch (e) {}

        console.log('[Swapka] Инициализация завершена. Пользователь:', currentUser);
        console.log('[Swapka] TG version:', tg.version, '| platform:', tg.platform,
                    '| fullscreen supported:', typeof tg.requestFullscreen === 'function');

    } catch (error) {
        console.error('[Swapka] Init error:', error);
    } finally {
        const splash = document.getElementById('splashScreen');
        if (splash) {
            setTimeout(() => {
                splash.classList.add('fade-out');
                setTimeout(() => { splash.style.display = 'none'; }, 600);
            }, 1400);
        }
    }
}

function wrapRenderFunctions() {
    const names = ['renderAds', 'renderFavorites', 'renderMyAds', 'renderMessagesList'];
    names.forEach(name => {
        const orig = window[name];
        if (typeof orig !== 'function' || orig.__wrapped) return;

        const wrapped = async function (...args) {
            const result = await orig.apply(this, args);
            updateAllEmptyStates();
            return result;
        };
        wrapped.__wrapped = true;
        window[name] = wrapped;
    });
}

document.addEventListener('DOMContentLoaded', initApp);

// ============================================================
// SWIPE DOWN TO CLOSE
// ============================================================

function initSwipeDownToClose(modalId, contentId, closeCallback) {
    const modal = document.getElementById(modalId);
    const content = document.getElementById(contentId);
    if (!modal || !content) return;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    content.addEventListener('touchstart', (e) => {
        if (content.scrollTop === 0) {
            startY = e.touches[0].clientY;
            currentY = startY;
            isDragging = true;
            content.style.transition = 'none';
        }
    }, { passive: true });

    content.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        currentY = e.touches[0].clientY;
        const diff = currentY - startY;
        if (diff > 0) modal.style.transform = `translateY(${diff}px)`;
    }, { passive: true });

    content.addEventListener('touchend', () => {
        if (!isDragging) return;
        isDragging = false;

        const diff = currentY - startY;
        modal.style.transition = 'transform 0.3s ease';

        if (diff > 100) {
            modal.style.transform = 'translateY(100%)';
            setTimeout(() => {
                closeCallback();
                modal.style.transform = '';
            }, 300);
        } else {
            modal.style.transform = 'translateY(0)';
        }
    });
}

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    navigateToFavorites,
    openFullscreenViewer,
    closeFullscreenViewer,
    toggleNavBar,
    setCenteredEmpty,
    updateAllEmptyStates,
    initSwipeDownToClose,
    handleDeepLink
});