// js/profile.js
// Все переменные состояния объявлены в core.js

// ============================================================
// THEME
// ============================================================

function setupTheme() {
    const saved = localStorage.getItem('swapka_theme');
    if (saved === 'dark') {
        document.body.classList.add('dark-theme');
        updateThemeIcon(true);
    } else {
        document.body.classList.remove('dark-theme');
        updateThemeIcon(false);
    }
}

function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('swapka_theme', isDark ? 'dark' : 'light');
    updateThemeIcon(isDark);
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

function updateThemeIcon(isDark) {
    const icon = document.getElementById('themeIcon');
    if (!icon) return;
    if (isDark) {
        icon.innerHTML = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
    } else {
        icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
}

// ============================================================
// PROFILE SETUP & RENDERING
// ============================================================

function setupProfile() {
    try {
        const nameEl = document.getElementById('myProfileName');
        const usernameEl = document.getElementById('myProfileUsername');
        const avatarEl = document.getElementById('myProfileAvatar');
        const placeholderEl = document.getElementById('myProfileAvatarPlaceholder');

        if (nameEl) {
            nameEl.textContent = currentUser.firstName + (currentUser.lastName ? ' ' + currentUser.lastName : '');
        }
        if (usernameEl) {
            usernameEl.textContent = currentUser.username ? '@' + currentUser.username : '';
        }

        if (currentUser.photoUrl) {
            if (avatarEl) {
                avatarEl.src = currentUser.photoUrl;
                avatarEl.style.display = 'block';
            }
            if (placeholderEl) {
                placeholderEl.style.display = 'none';
            }
        }

        updateProfileStars(currentUser.id, 'myProfileStars');
        
        // Рендерим объявления при загрузке профиля
        renderMyAds();
    } catch (e) {
        console.warn('setupProfile error:', e);
    }
}

// Функция рендера моих объявлений (исправленная)
function renderMyAds() {
    const grid = document.getElementById('myAdsGrid');
    const empty = document.getElementById('myAdsEmpty');
    
    if (!grid || !empty) return;

    // Фильтруем объявления текущего пользователя
    const myAds = adsCache.filter(a => String(a.userId) === String(currentUser.id));

    if (myAds.length > 0) {
        // Есть объявления: показываем сетку, скрываем пустое состояние
        grid.innerHTML = '';
        myAds.forEach(ad => grid.appendChild(createAdCard(ad)));
        grid.style.display = 'grid';
        empty.style.display = 'none';
    } else {
        // Нет объявлений: скрываем сетку, показываем центрированное сообщение
        grid.innerHTML = '';
        grid.style.display = 'none';
        empty.style.display = 'flex';
    }
}

// ============================================================
// STARS / RATING
// ============================================================

function updateProfileStars(userId, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const reviews = loadReviews().filter(r => String(r.toUserId) === String(userId));
    const avg = reviews.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : 0;

    container.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        if (avg >= i) {
            svg.classList.add('filled');
        } else if (avg >= i - 0.5) {
            svg.classList.add('half-filled');
        }
        svg.innerHTML = '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>';
        container.appendChild(svg);
    }
}

// ============================================================
// REVIEWS STORAGE (localStorage)
// ============================================================

function loadReviews() {
    try {
        return JSON.parse(localStorage.getItem('swapka_reviews') || '[]');
    } catch (e) {
        return [];
    }
}

function saveReviews(reviews) {
    localStorage.setItem('swapka_reviews', JSON.stringify(reviews));
}

// ============================================================
// REVIEWS MODAL
// ============================================================

function openReviewsModal(userId) {
    currentReviewUserId = userId;
    const modal = document.getElementById('reviewsModal');
    if (!modal) return;

    renderReviewsList(userId);
    hideReviewForm();
    modal.classList.add('active');
    
    // СКРЫВАЕМ НАВБАР ПРИ ОТКРЫТИИ
    toggleNavBar(false);
    
    tg.BackButton.show();
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
}

function closeReviewsModal() {
    const modal = document.getElementById('reviewsModal');
    if (modal) modal.classList.remove('active');
    currentReviewUserId = null;
    
    // ПОКАЗЫВАЕМ НАВБАР ОБРАТНО
    toggleNavBar(true);
    
    updateTelegramBackButton();
}

function renderReviewsList(userId) {
    const list = document.getElementById('reviewsList');
    const subtitle = document.getElementById('reviewsSubtitle');
    if (!list) return;

    const reviews = loadReviews().filter(r => String(r.toUserId) === String(userId));
    const avg = reviews.length > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
        : '0.0';

    if (subtitle) subtitle.textContent = `${reviews.length} отзывов · ${avg}`;

    list.innerHTML = '';
    if (reviews.length === 0) {
        list.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-secondary);">Отзывов пока нет</div>';
        return;
    }

    reviews.slice().reverse().forEach(review => {
        const wrapper = document.createElement('div');
        wrapper.className = 'review-item-wrapper';
        wrapper.dataset.reviewId = review.id;

        const stars = Array.from({ length: 5 }, (_, i) =>
            `<svg viewBox="0 0 24 24" style="fill:${i < review.rating ? 'var(--star-filled)' : 'var(--star-empty)'}"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`
        ).join('');

        const date = new Date(review.createdAt).toLocaleDateString('ru-RU');
        const isOwn = String(review.fromUserId) === String(currentUser.id);

        wrapper.innerHTML = `
            <div class="review-delete-bg">
                ${isOwn ? `
                    <button class="review-action-btn" onclick="deleteReview('${review.id}')">
                        <svg viewBox="0 0 24 24"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                        Удалить
                    </button>
                ` : `
                    <button class="review-action-btn" onclick="complainReview('${review.id}')">
                        <svg viewBox="0 0 24 24"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                        Пожаловаться
                    </button>
                `}
            </div>
            <button class="review-delete-btn"></button>
            <div class="review-item">
                <div class="review-header-row">
                    <div class="review-author-block">
                        <span class="review-author">${escapeHtml(review.fromUserName)}</span>
                        <span class="review-date">${date}</span>
                    </div>
                    <button class="review-options-btn" onclick="showReviewOptions(event, '${review.id}', ${isOwn})">
                        <svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                    </button>
                </div>
                <div class="review-stars">${stars}</div>
                <div class="review-text">${escapeHtml(review.text)}</div>
            </div>
        `;

        list.appendChild(wrapper);
        initReviewSwipe(wrapper);
    });
}

function initReviewSwipe(wrapper) {
    let startX = 0;
    let currentX = 0;
    const item = wrapper.querySelector('.review-item');
    const deleteBg = wrapper.querySelector('.review-delete-bg');
    const deleteBtn = wrapper.querySelector('.review-delete-btn');

    item.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        currentX = 0;
        item.classList.add('swiping');
    }, { passive: true });

    item.addEventListener('touchmove', (e) => {
        currentX = e.touches[0].clientX - startX;
        if (currentX < 0) {
            item.style.transform = `translateX(${currentX}px)`;
            if (Math.abs(currentX) > 50 && deleteBg) deleteBg.classList.add('visible');
            if (Math.abs(currentX) > 50 && deleteBtn) deleteBtn.classList.add('visible');
        }
    }, { passive: true });

    item.addEventListener('touchend', () => {
        item.classList.remove('swiping');
        if (currentX < -100) {
            item.style.transform = 'translateX(-140px)';
        } else {
            item.style.transform = 'translateX(0)';
            if (deleteBg) deleteBg.classList.remove('visible');
            if (deleteBtn) deleteBtn.classList.remove('visible');
        }
    });

    if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
            const id = wrapper.dataset.reviewId;
            const isOwn = wrapper.querySelector('.review-action-btn[onclick*="deleteReview"]');
            if (isOwn) deleteReview(id);
            else complainReview(id);
        });
    }
}

function showReviewOptions(event, reviewId, isOwn) {
    event.stopPropagation();
    if (isOwn) deleteReview(reviewId);
    else complainReview(reviewId);
}

// ============================================================
// REVIEW FORM
// ============================================================

function showReviewForm() {
    const area = document.getElementById('reviewInputArea');
    if (area) area.style.display = 'flex';
    currentReviewRating = 0;
    const textarea = document.getElementById('reviewText');
    if (textarea) textarea.value = '';
    updateReviewStars(0);
    checkReviewForm();
}

function hideReviewForm() {
    const area = document.getElementById('reviewInputArea');
    if (area) area.style.display = 'none';
}

function setReviewRating(rating) {
    currentReviewRating = rating;
    updateReviewStars(rating);
    checkReviewForm();
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

function updateReviewStars(rating) {
    const stars = document.querySelectorAll('.review-star-selector svg');
    stars.forEach((star, i) => {
        star.classList.toggle('active', i < rating);
    });
}

function checkReviewForm() {
    const textarea = document.getElementById('reviewText');
    const btn = document.getElementById('sendReviewBtn');
    if (!textarea || !btn) return;
    const hasText = textarea.value.trim().length > 0;
    const hasRating = currentReviewRating > 0;
    btn.classList.toggle('active', hasText && hasRating);
}

function submitReview() {
    const textarea = document.getElementById('reviewText');
    if (!textarea || !currentReviewUserId || currentReviewRating === 0) return;

    const text = textarea.value.trim();
    if (!text) return;

    const reviews = loadReviews();
    reviews.push({
        id: 'rev_' + Date.now(),
        toUserId: currentReviewUserId,
        fromUserId: currentUser.id,
        fromUserName: currentUser.firstName,
        rating: currentReviewRating,
        text: text,
        createdAt: Date.now()
    });
    saveReviews(reviews);

    hideReviewForm();
    renderReviewsList(currentReviewUserId);
    updateProfileStars(currentReviewUserId, 'myProfileStars');
    updateProfileStars(currentReviewUserId, 'otherProfileStars');

    showToast('Отзыв отправлен ✅');
    if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
}

function deleteReview(reviewId) {
    if (!confirm('Удалить отзыв?')) return;
    let reviews = loadReviews();
    reviews = reviews.filter(r => r.id !== reviewId);
    saveReviews(reviews);
    renderReviewsList(currentReviewUserId);
    updateProfileStars(currentReviewUserId, 'myProfileStars');
    showToast('Отзыв удалён');
}

function complainReview(reviewId) {
    showToast('Жалоба отправлена модератору');
}

// ============================================================
// OTHER PROFILE
// ============================================================

function renderOtherProfile(data) {
    if (!data) return;

    const nameEl = document.getElementById('otherProfileName');
    const usernameEl = document.getElementById('otherProfileUsername');
    const avatarEl = document.getElementById('otherProfileAvatar');
    const placeholderEl = document.getElementById('otherProfileAvatarPlaceholder');

    if (nameEl) nameEl.textContent = data.userName || 'Пользователь';
    if (usernameEl) usernameEl.textContent = data.userUsername ? '@' + data.userUsername : '';

    if (data.userPhoto) {
        if (avatarEl) {
            avatarEl.src = data.userPhoto;
            avatarEl.style.display = 'block';
        }
        if (placeholderEl) placeholderEl.style.display = 'none';
    } else {
        if (avatarEl) avatarEl.style.display = 'none';
        if (placeholderEl) placeholderEl.style.display = 'flex';
    }

    updateProfileStars(data.userId, 'otherProfileStars');

    const grid = document.getElementById('otherAdsGrid');
    const empty = document.getElementById('otherAdsEmpty');
    if (grid && empty) {
        grid.innerHTML = '';
        const userAds = adsCache.filter(a => String(a.userId) === String(data.userId));
        empty.style.display = userAds.length ? 'none' : 'flex';
        userAds.forEach(ad => grid.appendChild(createAdCard(ad)));
    }
}

function openOtherProfileFromDetail() {
    const ad = window.currentAdData;
    if (!ad) return;
    navigateTo('otherProfile', {
        userId: ad.userId,
        userName: ad.userName,
        userUsername: ad.userUsername,
        userPhoto: ad.userPhoto
    });
}

function openOtherProfileFromChat(chat) {
    if (!chat) return;
    navigateTo('otherProfile', {
        userId: chat.sellerId,
        userName: chat.sellerName,
        userUsername: chat.sellerUsername,
        userPhoto: chat.sellerPhoto
    });
}

// ============================================================
// WRITE TO USER FROM PROFILE
// ============================================================

function writeToUserFromProfile() {
    if (!currentReviewUserId) return;

    const userAds = adsCache.filter(a => String(a.userId) === String(currentReviewUserId));
    const ad = userAds[0] || {
        id: 'profile_' + currentReviewUserId,
        title: 'Личный чат',
        userId: currentReviewUserId,
        userName: document.getElementById('otherProfileName')?.textContent || 'Пользователь',
        userUsername: '',
        userPhoto: ''
    };

    currentAdForChat = ad;
    const chats = loadChats();
    let chat = chats.find(c => String(c.sellerId) === String(currentReviewUserId));

    if (!chat) {
        chat = {
            id: 'chat_' + Date.now(),
            adId: ad.id,
            adTitle: ad.title,
            sellerId: currentReviewUserId,
            sellerName: ad.userName || 'Пользователь',
            sellerPhoto: ad.userPhoto || '',
            sellerUsername: ad.userUsername || '',
            buyerId: currentUser.id,
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
            lastActive: Date.now()
        };
        chats.push(chat);
        saveChats(chats);
    }

    openChat(chat);
}

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    setupTheme, toggleTheme, setupProfile, updateProfileStars,
    loadReviews, saveReviews,
    openReviewsModal, closeReviewsModal, renderReviewsList,
    showReviewForm, hideReviewForm, setReviewRating, checkReviewForm, submitReview,
    deleteReview, complainReview, showReviewOptions,
    renderOtherProfile, openOtherProfileFromDetail, openOtherProfileFromChat,
    writeToUserFromProfile,
    renderMyAds // Экспортируем новую функцию
});