// js/navigation.js

// --- GLOBAL VARIABLES ---
var navStack = [];
const mainTabs = ['home', 'messages', 'profile', 'admin', 'favorites'];
let indicatorPhysics = { 
    isDragging: false, 
    currentTransformX: 0, 
    touchOffsetX: 0, 
    velocity: 0, 
    lastX: 0, 
    lastTime: 0, 
    currentIndex: 0, 
    cachedItemWidth: 0 
};

// --- ХЕЛПЕР: сброс состояния чата при уходе ---
function resetChatVisibility() {
    try {
        if (typeof isChatVisible !== 'undefined') {
            const chatScreen = document.getElementById('chatScreen');
            if (!chatScreen || !chatScreen.classList.contains('active')) {
                isChatVisible = false;
            }
        }
    } catch(e) {}
}

// --- NAVIGATION CORE ---
function navigateTo(screenId, data = null) {
    try { closeMessageActions(); } catch(e) {}
    const currentScreen = getCurrentScreenId();

    if (currentScreen && currentScreen !== screenId) {
        if (navStack[navStack.length - 1] !== currentScreen) {
            navStack.push(currentScreen);
        }
    }

    document.querySelectorAll('.page, .chat-screen, .detail-modal').forEach(el => {
        el.classList.remove('active');
    });

    let targetEl;
    if (screenId === 'home') targetEl = document.getElementById('pageHome');
    else if (screenId === 'favorites') targetEl = document.getElementById('pageFavorites');
    else if (screenId === 'messages') targetEl = document.getElementById('pageMessages');
    else if (screenId === 'profile') targetEl = document.getElementById('pageProfile');
    else if (screenId === 'admin') targetEl = document.getElementById('pageAdmin');
    else if (screenId === 'otherProfile') targetEl = document.getElementById('pageOtherProfile');
    else if (screenId === 'chat') targetEl = document.getElementById('chatScreen');
    else if (screenId === 'detail') targetEl = document.getElementById('detailModal');

    if (targetEl) {
        targetEl.classList.add('active');
    }

    // Сбрасываем видимость чата если уходим не в чат
    if (screenId !== 'chat') {
        resetChatVisibility();
    }

    const bottomNav = document.getElementById('bottomNav');
    if (mainTabs.includes(screenId)) {
        if (bottomNav) bottomNav.classList.remove('hidden');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        
        let tabToHighlight = screenId;
        if (screenId === 'favorites') tabToHighlight = 'home';
        
        const activeNav = document.querySelector(`.nav-item[data-tab="${tabToHighlight}"]`);
        if(activeNav) activeNav.classList.add('active');
        
        const index = mainTabs.indexOf(tabToHighlight);
        if (index !== -1 && activeNav) {
            updateIndicatorPosition(index, false);
            indicatorPhysics.currentIndex = index;
        }
    } else {
        if (bottomNav) bottomNav.classList.add('hidden');
    }

    updateTelegramBackButton();
    
    try {
        if (screenId === 'messages') {
            if (typeof fetchChatsFromServer === 'function') {
                fetchChatsFromServer();
            } else if (typeof renderMessages === 'function') {
                renderMessages();
            }
        }
        if (screenId === 'profile' && typeof renderMyAds === 'function') renderMyAds();
        if (screenId === 'home' && typeof renderAds === 'function') renderAds();
        if (screenId === 'favorites' && typeof renderFavorites === 'function') renderFavorites();
        if (screenId === 'admin' && typeof renderAdminStats === 'function') renderAdminStats();
        if (screenId === 'otherProfile' && data && typeof renderOtherProfile === 'function') renderOtherProfile(data);
    } catch(e) { console.warn('Render error:', e); }

    if (['home', 'messages', 'profile'].includes(screenId)) {
        navStack.length = 0;
        navStack.push(screenId);
    }

    const activePage = document.querySelector('.page.active');
    if (activePage) activePage.scrollTop = 0;
}

function goBack() {
    try { closeSettingsMenu(); } catch(e) {}
    try { closeMessageActions(); } catch(e) {}
    
    const createModal = document.getElementById('createModal');
    const reviewsModal = document.getElementById('reviewsModal');
    
    if (createModal && createModal.classList.contains('active')) {
        closeCreateModal();
        return;
    }
    if (reviewsModal && reviewsModal.classList.contains('active')) {
        closeReviewsModal();
        return;
    }

    // Если уходим из чата — сбрасываем видимость
    const chatScreen = document.getElementById('chatScreen');
    if (chatScreen && chatScreen.classList.contains('active')) {
        try {
            if (typeof isChatVisible !== 'undefined') isChatVisible = false;
            if (typeof currentChatId !== 'undefined') currentChatId = null;
            if (typeof currentChatPeer !== 'undefined') currentChatPeer = null;
            if (typeof stopPresenceTicker === 'function') stopPresenceTicker();
        } catch(e) {}
    }

    if (navStack.length <= 1) {
        navStack.length = 0;
        navStack.push('home');
        navigateTo('home');
        return;
    }

    navStack.pop();
    const previousScreen = navStack[navStack.length - 1] || 'home';
    
    document.querySelectorAll('.page, .chat-screen, .detail-modal').forEach(el => {
        el.classList.remove('active');
    });

    let targetEl;
    if (previousScreen === 'home') targetEl = document.getElementById('pageHome');
    else if (previousScreen === 'favorites') targetEl = document.getElementById('pageFavorites');
    else if (previousScreen === 'messages') targetEl = document.getElementById('pageMessages');
    else if (previousScreen === 'profile') targetEl = document.getElementById('pageProfile');
    else if (previousScreen === 'admin') targetEl = document.getElementById('pageAdmin');
    else if (previousScreen === 'otherProfile') targetEl = document.getElementById('pageOtherProfile');
    else if (previousScreen === 'chat') targetEl = document.getElementById('chatScreen');
    else if (previousScreen === 'detail') targetEl = document.getElementById('detailModal');

    if (targetEl) targetEl.classList.add('active');

    // Сбрасываем видимость чата если возвращаемся не в чат
    if (previousScreen !== 'chat') {
        resetChatVisibility();
    }

    const bottomNav = document.getElementById('bottomNav');
    if (mainTabs.includes(previousScreen)) {
        if (bottomNav) bottomNav.classList.remove('hidden');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        let tabToHighlight = previousScreen;
        if (previousScreen === 'favorites') tabToHighlight = 'home';
        const activeNav = document.querySelector(`.nav-item[data-tab="${tabToHighlight}"]`);
        if(activeNav) activeNav.classList.add('active');
        const index = mainTabs.indexOf(tabToHighlight);
        if (index !== -1 && activeNav) {
            updateIndicatorPosition(index, false);
            indicatorPhysics.currentIndex = index;
        }
    } else {
        if (bottomNav) bottomNav.classList.add('hidden');
    }
    
    updateTelegramBackButton();
    const activePage = document.querySelector('.page.active');
    if (activePage) activePage.scrollTop = 0;
}

function getCurrentScreenId() {
    const activePage = document.querySelector('.page.active');
    if (activePage) {
        const id = activePage.id;
        if (id === 'pageHome') return 'home';
        if (id === 'pageMessages') return 'messages';
        if (id === 'pageProfile') return 'profile';
        if (id === 'pageFavorites') return 'favorites';
        if (id === 'pageAdmin') return 'admin';
        if (id === 'pageOtherProfile') return 'otherProfile';
        return id.replace('page', '').toLowerCase();
    }
    const activeChat = document.querySelector('.chat-screen.active');
    if (activeChat) return 'chat';
    const activeDetail = document.querySelector('.detail-modal.active');
    if (activeDetail) return 'detail';
    return null;
}

function updateTelegramBackButton() {
    try {
        const currentScreen = getCurrentScreenId();
        const reviewsModal = document.getElementById('reviewsModal');
        const createModal = document.getElementById('createModal');
        const reviewInputArea = document.getElementById('reviewInputArea');
        
        const isCreateModalOpen = createModal && createModal.classList.contains('active');
        const isReviewsModalOpen = reviewsModal && reviewsModal.classList.contains('active');
        const isReviewFormOpen = reviewInputArea && reviewInputArea.style.display === 'flex';

        if (isCreateModalOpen || isReviewsModalOpen || isReviewFormOpen) {
            tg.BackButton.show();
            return;
        }

        if (!currentScreen || mainTabs.includes(currentScreen)) {
            if (currentScreen === 'favorites') {
                tg.BackButton.show();
            } else {
                tg.BackButton.hide();
            }
        } else {
            tg.BackButton.show();
        }
    } catch(e) {}
}

// --- INDICATOR PHYSICS ---
function initIndicatorPhysics() {
    const navPill = document.getElementById('navPill');
    if (!navPill) return;
    
    const navItems = document.querySelectorAll('.nav-item');
    const visibleItems = Array.from(navItems).filter(i => i.style.display !== 'none');
    
    if(visibleItems.length > 0) {
        indicatorPhysics.cachedItemWidth = visibleItems[0].offsetWidth;
    }
    
    updateIndicatorPosition(0, false);
    
    window.addEventListener('resize', () => {
        const visibleItems = Array.from(document.querySelectorAll('.nav-item')).filter(i => i.style.display !== 'none');
        if(visibleItems.length > 0) indicatorPhysics.cachedItemWidth = visibleItems[0].offsetWidth;
        updateIndicatorPosition(indicatorPhysics.currentIndex, false);
    });
}

function updateIndicatorPosition(index, isDragging = false) {
    const navIndicator = document.getElementById('navIndicator');
    if (!navIndicator) return;
    
    const navItems = document.querySelectorAll('.nav-item');
    
    if (!indicatorPhysics.cachedItemWidth || indicatorPhysics.cachedItemWidth === 0) {
        const navItem = navItems[index] || navItems[0];
        if (navItem) indicatorPhysics.cachedItemWidth = navItem.offsetWidth;
    }

    const targetX = index * indicatorPhysics.cachedItemWidth;
    indicatorPhysics.currentTransformX = targetX;
    indicatorPhysics.currentIndex = index;

    if (isDragging) return;

    navIndicator.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), width 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s ease';
    navIndicator.style.transform = `translate3d(${targetX}px, 0, 0) scale(1)`;
    
    const totalItems = Array.from(navItems).filter(i => i.style.display !== 'none').length;
    const itemWidthPercent = 100 / totalItems;
    navIndicator.style.width = `calc(${itemWidthPercent}% - 8px)`;
    navIndicator.style.borderRadius = '24px';
}

function switchTab(tab, index) {
    navigateTo(tab);
    setTimeout(() => {
        updateIndicatorPosition(index, false);
    }, 50);
}

// --- ДЕЛЕГИРОВАНИЕ СОБЫТИЙ ---
function setupNavigationEvents() {
    document.addEventListener('click', function(e) {
        const navItem = e.target.closest('.nav-item');
        if (!navItem) return;
        
        e.preventDefault();
        const tab = navItem.getAttribute('data-tab');
        const navItems = Array.from(document.querySelectorAll('.nav-item'));
        const index = navItems.indexOf(navItem);
        
        if (tab && index !== -1) {
            switchTab(tab, index);
        }
    });

    document.addEventListener('touchstart', function(e) {
        const navPill = e.target.closest('#navPill');
        if (!navPill) return;
        
        indicatorPhysics.isDragging = true;
        indicatorPhysics.lastX = e.touches[0].clientX;
        indicatorPhysics.lastTime = Date.now();
        indicatorPhysics.velocity = 0;
        
        const navItems = document.querySelectorAll('.nav-item');
        navItems.forEach((item, idx) => { 
            if(item.classList.contains('active')) indicatorPhysics.currentIndex = idx; 
        });
        
        indicatorPhysics.touchOffsetX = e.touches[0].clientX - indicatorPhysics.currentTransformX;
        const navIndicator = document.getElementById('navIndicator');
        if (navIndicator) navIndicator.style.transition = 'none';
    }, { passive: true });

    document.addEventListener('touchmove', function(e) {
        if (!indicatorPhysics.isDragging) return;
        const navPill = e.target.closest('#navPill');
        if (!navPill) return;
        
        const touchX = e.touches[0].clientX;
        const currentTime = Date.now();
        const dt = currentTime - indicatorPhysics.lastTime;
        
        if (dt > 10) { 
            indicatorPhysics.velocity = (touchX - indicatorPhysics.lastX) / dt; 
            indicatorPhysics.lastX = touchX; 
            indicatorPhysics.lastTime = currentTime; 
        }
        
        let newX = touchX - indicatorPhysics.touchOffsetX;
        const navItems = document.querySelectorAll('.nav-item');
        const visibleItems = Array.from(navItems).filter(i => i.style.display !== 'none');
        const maxIndex = visibleItems.length - 1;
        const minX = 0;
        const maxX = maxIndex * indicatorPhysics.cachedItemWidth;
        const limit = indicatorPhysics.cachedItemWidth * 0.4;
        
        if (newX < minX - limit) newX = (minX - limit) + (newX - (minX - limit)) * 0.15;
        else if (newX > maxX + limit) newX = (maxX + limit) + (newX - (maxX + limit)) * 0.15;
        
        const diffFromCenter = Math.abs(newX - (indicatorPhysics.currentIndex * indicatorPhysics.cachedItemWidth));
        const stretch = Math.min(diffFromCenter / 100, 0.25);
        
        const navIndicator = document.getElementById('navIndicator');
        if (navIndicator) {
            navIndicator.style.transform = `translate3d(${newX}px, 0, 0) scale(1.2)`;
            navIndicator.style.width = `calc(33.33% - 8px + ${stretch * 15}px)`;
            navIndicator.style.borderRadius = `${24 - stretch * 8}px`;
        }
        
        indicatorPhysics.currentTransformX = newX;
    }, { passive: true });

    document.addEventListener('touchend', function(e) {
        if (!indicatorPhysics.isDragging) return;
        const navPill = e.target.closest('#navPill');
        if (!navPill) return;
        
        indicatorPhysics.isDragging = false;
        
        const momentum = indicatorPhysics.velocity * 15;
        let finalX = indicatorPhysics.currentTransformX + momentum;
        
        const navItems = document.querySelectorAll('.nav-item');
        const visibleItems = Array.from(navItems).filter(i => i.style.display !== 'none');
        const maxIndex = visibleItems.length - 1;
        finalX = Math.max(0, Math.min(finalX, maxIndex * indicatorPhysics.cachedItemWidth));
        
        let targetIndex = Math.round(finalX / indicatorPhysics.cachedItemWidth);
        targetIndex = Math.max(0, Math.min(maxIndex, targetIndex));
        
        const newTab = visibleItems[targetIndex].getAttribute('data-tab');
        const currentTab = visibleItems[indicatorPhysics.currentIndex].getAttribute('data-tab');
        
        if (newTab !== currentTab) switchTab(newTab, targetIndex);
        else updateIndicatorPosition(indicatorPhysics.currentIndex, false);
        
        const itemWidthPercent = 100 / visibleItems.length;
        const navIndicator = document.getElementById('navIndicator');
        if (navIndicator) {
            navIndicator.style.width = `calc(${itemWidthPercent}% - 8px)`;
            navIndicator.style.borderRadius = '24px';
        }
    });
}

// --- EDGE SWIPE BACK GESTURE ---
function setupEdgeSwipe() {
    let edgeSwipeStartX = 0;
    let edgeSwipeStartY = 0;
    let isEdgeSwiping = false;
    const EDGE_THRESHOLD = 30;
    const SWIPE_DISTANCE = 80;

    document.addEventListener('touchstart', (e) => {
        const fullscreenViewer = document.getElementById('fullscreenViewer');
        if (fullscreenViewer && fullscreenViewer.classList.contains('active')) return;
        const touch = e.touches[0];
        if (touch.clientX <= EDGE_THRESHOLD) {
            edgeSwipeStartX = touch.clientX;
            edgeSwipeStartY = touch.clientY;
            isEdgeSwiping = true;
        }
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        if (!isEdgeSwiping) return;
        isEdgeSwiping = false;
        const touch = e.changedTouches[0];
        const diffX = touch.clientX - edgeSwipeStartX;
        const diffY = Math.abs(touch.clientY - edgeSwipeStartY);
        
        if (diffX > SWIPE_DISTANCE && diffY < 100) {
            const currentScreen = getCurrentScreenId();
            const swipeBackScreens = ['favorites', 'chat', 'detail', 'otherProfile'];
            if (swipeBackScreens.includes(currentScreen)) {
                goBack();
                if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
            }
        }
    }, { passive: true });
}

// Telegram Back Button Handler
try {
    tg.BackButton.onClick(() => {
        try {
            const fullscreenViewer = document.getElementById('fullscreenViewer');
            if (fullscreenViewer && fullscreenViewer.classList.contains('active')) {
                closeFullscreenViewer();
                return;
            }
            const reviewInputArea = document.getElementById('reviewInputArea');
            if (reviewInputArea && reviewInputArea.style.display === 'flex') {
                hideReviewForm();
                return;
            }
            const reviewsModal = document.getElementById('reviewsModal');
            if (reviewsModal && reviewsModal.classList.contains('active')) {
                closeReviewsModal();
                return;
            }
            const createModal = document.getElementById('createModal');
            if (createModal && createModal.classList.contains('active')) {
                closeCreateModal();
                return;
            }
            goBack();
        } catch(e) {
            console.warn('BackButton handler error:', e);
        }
    });
} catch(e) {}