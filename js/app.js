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
        const response = await fetch(url);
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
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url} -> ${response.status}`);
        container.insertAdjacentHTML('beforeend', await response.text());
    } catch (error) {
        console.error('Ошибка загрузки компонента:', error);
    }
}

// ============================================================
// HELPERS & NAVBAR TOGGLE
// ============================================================

function setRandomSearchPlaceholder() {
    const input = document.getElementById('searchInput');
    if (!input) return;
    const variants = ['Поиск объявлений...', 'Что ищем сегодня?', 'Найти товар...', 'Скейт, одежда, техника...'];
    input.placeholder = variants[Math.floor(Math.random() * variants.length)];
}

function navigateToFavorites() {
    navigateTo('favorites');
}

function removeAttachedPhoto() {
    attachedChatPhoto = null;
    const preview = document.getElementById('attachedPhotoPreview');
    if (preview) preview.style.display = 'none';
}

// Функция управления видимостью навбара
function toggleNavBar(show) {
    // Пробуем найти по ID bottomNav или nav-container
    const nav = document.getElementById('bottomNav') || document.getElementById('nav-container');
    if (nav) {
        if (show) nav.classList.remove('hidden');
        else nav.classList.add('hidden');
    }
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
    tg.BackButton.show();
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
// EVENT BINDINGS
// ============================================================

function bindEvents() {
    // Прямая привязка к кнопке создания
    const createBtn = document.getElementById('openCreateBtn');
    if (createBtn) {
        createBtn.onclick = (e) => {
            e.preventDefault();
            openCreateModal(null);
        };
    }

    // Дублирующее делегирование
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('#openCreateBtn');
        if (!btn) return;
        e.preventDefault();
        openCreateModal(null);
    });

    // Закрытие модалок по клику на затемненный фон (Оверлей)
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

    // Поиск
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        let searchTimeout;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => renderAds(e.target.value), 250);
        });
    }

    // Чат ввод
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
    }

    // Просмотрщик фото
    const viewer = document.getElementById('fullscreenViewer');
    if (viewer) {
        viewer.addEventListener('click', (e) => {
            if (e.target === viewer) closeFullscreenViewer();
        });
    }

    // Клавиатура Escape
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
        // 1. Загрузка компонентов
        await Promise.all([
            loadComponent('#app-header-container', 'components/header.html'),
            loadComponent('#nav-container', 'components/nav-bar.html')
        ]);
        await loadComponent('#pages-container', 'components/home-page.html');
        await appendComponent('#pages-container', 'components/messages-page.html');
        await appendComponent('#pages-container', 'components/profile-page.html');
        await loadComponent('#modals-container', 'components/modals.html');

        // 2. НАВИГАЦИЯ ПЕРВОЙ — критично для работы табов
        initIndicatorPhysics();
        setupNavigationEvents();
        setupEdgeSwipe();

        // 3. Остальное в try/catch
        try { setupTheme(); } catch(e) { console.warn('Theme error:', e); }
        try { setupProfile(); } catch(e) { console.warn('Profile error:', e); }

        setRandomSearchPlaceholder();
        await renderAds();
        updateProfileStars(currentUser.id, 'myProfileStars');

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

        console.log('[Swapka] Инициализация завершена. Пользователь:', currentUser);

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

document.addEventListener('DOMContentLoaded', initApp);

// Функция для закрытия модалок свайпом вниз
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
            isDragging = true;
            content.style.transition = 'none';
        }
    }, { passive: true });

    content.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        currentY = e.touches[0].clientY;
        const diff = currentY - startY;
        
        if (diff > 0) {
            modal.style.transform = `translateY(${diff}px)`;
        }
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
    tg, currentUser, isAdmin,
    navigateTo, goBack, navigateToFavorites, switchTab,
    openCreateModal, closeCreateModal, createAd,
    addPhoto, handlePhotoSelect, removePhoto,
    toggleFavorite, shareAd, toggleSettingsMenu,
    editCurrentAd, deleteCurrentAdFromDetail, goToSlide, contactSeller,
    openOtherProfileFromDetail, openOtherProfileFromChat,
    openChat, sendMessage, handleChatPhotoSelect, removeAttachedPhoto,
    closeMessageActions, startEditMessage, deleteSelectedMessage, confirmEdit,
    openReviewsModal, closeReviewsModal, showReviewForm, hideReviewForm,
    setReviewRating, checkReviewForm, submitReview, complainReview,
    deleteReview, showReviewOptions,
    openFullscreenViewer, closeFullscreenViewer, showToast,
    renderAds, renderMyAds, renderFavorites, refreshAdsCache,
    toggleNavBar // Экспортируем функцию управления навбаром
});