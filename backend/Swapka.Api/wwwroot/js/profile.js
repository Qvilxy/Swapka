// js/profile.js
// Профиль, тема, аватар, отзывы, чужой профиль.

let reviewRating = 0;
let currentProfileUserId = null;

// ============================================================
// ТЕМА
// ============================================================

function setupTheme() {
    const saved = loadTheme();
    applyTheme(saved);
}

function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('dark-theme', isDark);

    try {
        tg.setHeaderColor(isDark ? '#1a1a1a' : '#ffffff');
        tg.setBackgroundColor(isDark ? '#1a1a1a' : '#ffffff');
        tg.setBottomBarColor(isDark ? '#1a1a1a' : '#ffffff');
    } catch (e) {}

    updateMoonIcon(isDark);
}

function toggleTheme() {
    const isDark = document.body.classList.contains('dark-theme');
    const next = isDark ? 'light' : 'dark';
    saveTheme(next);
    applyTheme(next);
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

function updateMoonIcon(isDark) {
    const btn = document.getElementById('moonBtn');
    if (!btn) return;

    btn.innerHTML = isDark
        ? `<svg viewBox="0 0 24 24">
               <circle cx="12" cy="12" r="5"/>
               <line x1="12" y1="1" x2="12" y2="3"/>
               <line x1="12" y1="21" x2="12" y2="23"/>
               <line x1="4.2" y1="4.2" x2="5.6" y2="5.6"/>
               <line x1="18.4" y1="18.4" x2="19.8" y2="19.8"/>
               <line x1="1" y1="12" x2="3" y2="12"/>
               <line x1="21" y1="12" x2="23" y2="12"/>
               <line x1="4.2" y1="19.8" x2="5.6" y2="18.4"/>
               <line x1="18.4" y1="5.6" x2="19.8" y2="4.2"/>
           </svg>`
        : `<svg viewBox="0 0 24 24">
               <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
           </svg>`;
}

// ============================================================
// АВАТАР
// ============================================================

function restoreMyAvatar() {
    const saved = safeGetLocal('swapka_avatar_' + currentUser.id);
    if (saved) currentUser.photoUrl = saved;
}

function safeGetLocal(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}

function safeSetLocal(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
}

function pickMyAvatar() {
    let input = document.getElementById('avatarInput');

    if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'avatarInput';
        input.accept = 'image/*';
        input.style.display = 'none';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) uploadMyAvatar(file);
            e.target.value = '';
        };
        document.body.appendChild(input);
    }

    input.click();
}

async function uploadMyAvatar(file) {
    compressImage(file, async (dataUrl) => {
        try {
            const res = await fetch('/api/users', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: currentUser.id,
                    name: currentUser.firstName,
                    username: currentUser.username || null,
                    photoData: dataUrl
                })
            });

            if (!res.ok) throw new Error('HTTP ' + res.status);

            currentUser.photoUrl = dataUrl;
            safeSetLocal('swapka_avatar_' + currentUser.id, dataUrl);

            setupProfile();
            if (typeof registerPresence === 'function') registerPresence();
            showToast('Аватар обновлён');

        } catch (e) {
            console.error('uploadMyAvatar:', e);
            showToast('Не удалось загрузить аватар');
        }
    }, 512, 0.85);
}

// ============================================================
// МОЙ ПРОФИЛЬ
// ============================================================

function setupProfile() {
    restoreMyAvatar();

    const nameEl = document.getElementById('myProfileName');
    if (nameEl) nameEl.textContent = currentUser.firstName || 'Пользователь';

    const usernameEl = document.getElementById('myProfileUsername');
    if (usernameEl) {
        if (currentUser.username) {
            usernameEl.textContent = '@' + currentUser.username;
            usernameEl.style.display = 'block';
        } else if (currentUser.isGuest) {
            usernameEl.textContent = 'Гостевой режим';
            usernameEl.style.display = 'block';
        } else {
            usernameEl.style.display = 'none';
        }
    }

    renderAvatarInto('myProfileAvatar', currentUser.firstName, currentUser.photoUrl, true);
    updateProfileStars(currentUser.id, 'myProfileStars');

    const moonBtn = document.getElementById('moonBtn');
    if (moonBtn && !moonBtn.__bound) {
        moonBtn.onclick = toggleTheme;
        moonBtn.__bound = true;
    }
    updateMoonIcon(document.body.classList.contains('dark-theme'));
}

// !!! ИСПРАВЛЕНО: использует getAvatarSrc для проксирования Telegram URL !!!
function renderAvatarInto(elementId, name, photo, clickable) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const src = getAvatarSrc(photo);

    if (src) {
        el.innerHTML = `<img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
        const img = el.querySelector('img');
        img.onerror = () => {
            el.innerHTML = `<div class="avatar-letter">${escapeHtml((name || '?').charAt(0).toUpperCase())}</div>`;
        };
    } else {
        el.innerHTML = `<div class="avatar-letter">${escapeHtml((name || '?').charAt(0).toUpperCase())}</div>`;
    }

    if (clickable) {
        el.style.cursor = 'pointer';
        el.onclick = pickMyAvatar;
    }
}

// ============================================================
// ЗВЁЗДЫ РЕЙТИНГА
// ============================================================

function starsMarkup(rating, size = 24) {
    const value = Number(rating) || 0;
    let html = '';

    for (let i = 1; i <= 5; i++) {
        let cls = '';
        if (value >= i) cls = 'filled';
        else if (value >= i - 0.5) cls = 'half-filled';

        html += `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>`;
    }

    return html;
}

function ensureHalfStarGradient() {
    if (document.getElementById('halfStarGradientDef')) return;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'halfStarGradientDef';
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = `
        <defs>
            <linearGradient id="half-star-gradient">
                <stop offset="50%" stop-color="var(--star-filled)"/>
                <stop offset="50%" stop-color="var(--star-empty)"/>
            </linearGradient>
        </defs>`;
    document.body.appendChild(svg);
}

function loadReviews() {
    try {
        const raw = localStorage.getItem('swapka_reviews');
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
}

function saveReviews(data) {
    safeSetLocal('swapka_reviews', JSON.stringify(data || {}));
}

function getUserRating(userId) {
    const all = loadReviews();
    const list = all[String(userId)] || [];
    if (list.length === 0) return { average: 0, count: 0 };

    const sum = list.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return {
        average: Math.round((sum / list.length) * 2) / 2,
        count: list.length
    };
}

function updateProfileStars(userId, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    ensureHalfStarGradient();

    const { average, count } = getUserRating(userId);
    container.innerHTML = starsMarkup(average);

    const label = container.parentNode?.querySelector('.rating-label-btn');
    if (label) {
        label.textContent = count > 0
            ? `${average.toFixed(1)} · ${count} ${pluralReviews(count)}`
            : 'Нет отзывов';
    }
}

function pluralReviews(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'отзыв';
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'отзыва';
    return 'отзывов';
}

// ============================================================
// ЧУЖОЙ ПРОФИЛЬ
// ============================================================

async function renderOtherProfile(data) {
    if (!data) return;

    currentProfileUserId = data.userId;

    const nameEl = document.getElementById('otherProfileName');
    if (nameEl) nameEl.textContent = data.userName || 'Пользователь';

    const usernameEl = document.getElementById('otherProfileUsername');
    if (usernameEl) {
        if (data.userUsername) {
            usernameEl.textContent = '@' + data.userUsername;
            usernameEl.style.display = 'block';
        } else {
            usernameEl.style.display = 'none';
        }
    }

    renderAvatarInto('otherProfileAvatar', data.userName, data.userPhoto, false);
    updateProfileStars(data.userId, 'otherProfileStars');

    // подтягиваем актуальные данные с сервера
    try {
        const res = await fetch(`/api/users/${data.userId}`);
        if (res.ok) {
            const u = await res.json();
            if (nameEl && u.name) nameEl.textContent = u.name;
            if (usernameEl && u.username) {
                usernameEl.textContent = '@' + u.username;
                usernameEl.style.display = 'block';
            }
            renderAvatarInto('otherProfileAvatar', u.name || data.userName, u.photo || data.userPhoto, false);
        }
    } catch (e) {}

    renderOtherProfileAds(data.userId);
}

function renderOtherProfileAds(userId) {
    const grid = document.getElementById('otherAdsGrid');
    if (!grid) return;

    grid.innerHTML = '';

    const list = (adsCache || []).filter(a => String(a.userId) === String(userId));
    grid.style.display = list.length ? 'grid' : 'none';

    list.forEach(ad => {
        if (typeof createAdCard === 'function') {
            grid.appendChild(createAdCard(ad));
        }
    });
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

// ============================================================
// ОТЗЫВЫ: МОДАЛКА
// ============================================================

function openReviewsModal(userId) {
    currentProfileUserId = userId || currentProfileUserId || currentUser.id;

    const modal = document.getElementById('reviewsModal');
    if (!modal) return;

    const title = document.getElementById('reviewsTitle');
    if (title) {
        const isMe = String(currentProfileUserId) === String(currentUser.id);
        title.textContent = isMe ? 'Мои отзывы' : 'Отзывы';
    }

    hideReviewForm();
    renderReviewsList(currentProfileUserId);

    modal.classList.add('active');
    if (typeof hideBottomNav === 'function') hideBottomNav();
    try { tg.BackButton.show(); } catch (e) {}
}

function closeReviewsModal() {
    const modal = document.getElementById('reviewsModal');
    if (modal) modal.classList.remove('active');

    hideReviewForm();

    const current = typeof getCurrentScreenId === 'function' ? getCurrentScreenId() : null;
    if (current && typeof mainTabs !== 'undefined' && mainTabs.includes(current)) {
        if (typeof showBottomNav === 'function') showBottomNav();
    }

    if (typeof updateTelegramBackButton === 'function') updateTelegramBackButton();
}

function renderReviewsList(userId) {
    const list = document.getElementById('reviewsList');
    if (!list) return;

    const all = loadReviews();
    const reviews = (all[String(userId)] || []).slice().sort((a, b) => b.timestamp - a.timestamp);

    list.innerHTML = '';

    if (reviews.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'reviews-empty-centered';
        empty.textContent = 'Пока нет отзывов';
        list.appendChild(empty);
        return;
    }

    reviews.forEach(review => {
        const wrapper = document.createElement('div');
        wrapper.className = 'review-item-wrapper';

        const item = document.createElement('div');
        item.className = 'review-item';

        const date = new Date(review.timestamp).toLocaleDateString('ru-RU', {
            day: 'numeric', month: 'short'
        });

        const canDelete = String(review.authorId) === String(currentUser.id);

        item.innerHTML = `
            <div class="review-header-row">
                <div class="review-author-block">
                    <span class="review-author">${escapeHtml(review.authorName || 'Пользователь')}</span>
                    <span class="review-date">${date}</span>
                </div>
            </div>
            <div class="review-stars">${starsMarkup(review.rating, 20)}</div>
            <div class="review-text">${escapeHtml(review.text || '')}</div>`;

        wrapper.appendChild(item);

        if (canDelete) {
            const bg = document.createElement('div');
            bg.className = 'review-delete-bg';
            bg.innerHTML = `
                <button class="review-action-btn" type="button">
                    <svg viewBox="0 0 24 24">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    </svg>
                    Удалить
                </button>`;

            const hitArea = document.createElement('button');
            hitArea.className = 'review-delete-btn';
            hitArea.type = 'button';
            hitArea.onclick = (e) => {
                e.stopPropagation();
                deleteReview(userId, review.id);
            };

            wrapper.insertBefore(bg, item);
            wrapper.appendChild(hitArea);

            initReviewSwipe(item, bg, hitArea);
        }

        list.appendChild(wrapper);
    });
}

function initReviewSwipe(item, bg, hitArea) {
    let startX = 0, currentX = 0, swiping = false;
    const WIDTH = 140;

    item.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        currentX = startX;
        swiping = true;
        item.classList.add('swiping');
    }, { passive: true });

    item.addEventListener('touchmove', (e) => {
        if (!swiping) return;
        const x = e.touches[0].clientX;
        const diff = startX - x;
        if (diff > 0) {
            currentX = x;
            item.style.transform = `translateX(-${Math.min(diff, WIDTH)}px)`;
        }
    }, { passive: true });

    item.addEventListener('touchend', () => {
        if (!swiping) return;
        swiping = false;
        item.classList.remove('swiping');

        const diff = startX - currentX;
        if (diff > WIDTH / 2) {
            item.style.transform = `translateX(-${WIDTH}px)`;
            bg.classList.add('visible');
            hitArea.classList.add('visible');
        } else {
            item.style.transform = 'translateX(0)';
            bg.classList.remove('visible');
            hitArea.classList.remove('visible');
        }
    });
}

// ============================================================
// ОТЗЫВЫ: ФОРМА
// ============================================================

function showReviewForm() {
    if (String(currentProfileUserId) === String(currentUser.id)) {
        showToast('Нельзя оставить отзыв себе');
        return;
    }

    const area = document.getElementById('reviewInputArea');
    if (area) area.style.display = 'flex';

    reviewRating = 0;
    const ta = document.getElementById('reviewText');
    if (ta) ta.value = '';

    renderStarSelector();
    checkReviewForm();
    try { tg.BackButton.show(); } catch (e) {}
}

function hideReviewForm() {
    const area = document.getElementById('reviewInputArea');
    if (area) area.style.display = 'none';

    reviewRating = 0;
    const ta = document.getElementById('reviewText');
    if (ta) ta.value = '';

    if (typeof updateTelegramBackButton === 'function') updateTelegramBackButton();
}

function renderStarSelector() {
    const selector = document.getElementById('reviewStarSelector');
    if (!selector) return;

    selector.innerHTML = '';

    for (let i = 1; i <= 5; i++) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = `<svg class="${i <= reviewRating ? 'active' : ''}" viewBox="0 0 24 24">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>`;

        const svg = wrapper.firstChild;
        svg.onclick = () => setReviewRating(i);
        selector.appendChild(svg);
    }
}

function setReviewRating(value) {
    reviewRating = Number(value) || 0;
    renderStarSelector();
    checkReviewForm();
    if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
}

function checkReviewForm() {
    const ta = document.getElementById('reviewText');
    const btn = document.getElementById('sendReviewBtn');
    if (!btn) return;

    const hasText = ta && ta.value.trim().length > 0;
    const ok = reviewRating > 0 && hasText;
    btn.classList.toggle('active', ok);
}

function submitReview() {
    const ta = document.getElementById('reviewText');
    const text = ta ? ta.value.trim() : '';

    if (reviewRating <= 0 || !text) {
        showToast('Поставьте оценку и напишите отзыв');
        return;
    }

    const all = loadReviews();
    const key = String(currentProfileUserId);
    if (!all[key]) all[key] = [];

    all[key].push({
        id: 'rev_' + Date.now(),
        authorId: currentUser.id,
        authorName: currentUser.firstName,
        rating: reviewRating,
        text: text,
        timestamp: Date.now()
    });

    saveReviews(all);

    hideReviewForm();
    renderReviewsList(currentProfileUserId);
    updateProfileStars(currentProfileUserId, 'otherProfileStars');

    if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
    showToast('Отзыв отправлен');
}

function deleteReview(userId, reviewId) {
    const all = loadReviews();
    const key = String(userId);
    if (!all[key]) return;

    all[key] = all[key].filter(r => r.id !== reviewId);
    saveReviews(all);

    renderReviewsList(userId);
    updateProfileStars(userId, 'otherProfileStars');
    updateProfileStars(userId, 'myProfileStars');

    if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
}

function complainReview(reviewId) {
    showToast('Жалоба отправлена');
}

function showReviewOptions(reviewId) {
    showToast('Действия с отзывом');
}

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    setupTheme,
    applyTheme,
    toggleTheme,
    setupProfile,
    restoreMyAvatar,
    pickMyAvatar,
    uploadMyAvatar,
    renderAvatarInto,
    starsMarkup,
    updateProfileStars,
    getUserRating,
    renderOtherProfile,
    renderOtherProfileAds,
    openOtherProfileFromDetail,
    openReviewsModal,
    closeReviewsModal,
    renderReviewsList,
    showReviewForm,
    hideReviewForm,
    setReviewRating,
    checkReviewForm,
    submitReview,
    deleteReview,
    complainReview,
    showReviewOptions
});