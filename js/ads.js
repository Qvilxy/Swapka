// js/ads.js
// ВАЖНО: все переменные состояния (selectedPhotos, editingAdId, adsCache и др.) объявлены в core.js

// ============================================================
// DATA LAYER — работа с ASP.NET Core API
// ============================================================

async function refreshAdsCache() {
    try {
        adsCache = await fetchAds();
    } catch (e) {
        console.error('API недоступен:', e);
        adsCache = [];
    }
    return adsCache;
}

// ============================================================
// RENDERING
// ============================================================

async function renderAds(filter = '') {
    const grid = document.getElementById('adsGrid');
    const empty = document.getElementById('homeEmpty');
    if (!grid || !empty) return;

    grid.innerHTML = '';
    empty.style.display = 'flex';
    const textEl = empty.querySelector('.empty-state-text');
    if (textEl) textEl.textContent = 'Загрузка...';

    const ads = await refreshAdsCache();
    let filtered = ads;

    if (filter.trim()) {
        const q = filter.toLowerCase().trim();
        filtered = ads.filter(a => (a.title || '').toLowerCase().includes(q));
    }

    if (filtered.length === 0) {
        empty.style.display = 'flex';
        if (textEl) textEl.textContent = filter.trim() ? 'Ничего не найдено' : 'Пока нет объявлений';
    } else {
        empty.style.display = 'none';
        filtered.forEach(ad => grid.appendChild(createAdCard(ad)));
    }

    // Обновляем зависимые списки, если они уже отрисованы
    renderMyAds();
    renderFavorites();
    renderAdminStats();
}

function renderFavorites() {
    const grid = document.getElementById('favGrid');
    const empty = document.getElementById('favEmpty');
    if (!grid || !empty) return;

    const favIds = loadFavorites().map(String);
    grid.innerHTML = '';
    const list = adsCache.filter(ad => favIds.includes(String(ad.id)));

    empty.style.display = list.length ? 'none' : 'flex';
    list.forEach(ad => grid.appendChild(createAdCard(ad)));
}

function renderMyAds() {
    const grid = document.getElementById('myAdsGrid');
    const empty = document.getElementById('myAdsEmpty');
    if (!grid || !empty) return;

    grid.innerHTML = '';
    const list = adsCache.filter(ad => String(ad.userId) === String(currentUser.id));

    empty.style.display = list.length ? 'none' : 'flex';
    list.forEach(ad => grid.appendChild(createAdCard(ad)));
}

function renderAdminStats() {
    const el = document.getElementById('adminAdCount');
    if (el) el.textContent = adsCache.length;
}

function createAdCard(ad) {
    const card = document.createElement('div');
    card.className = 'ad-card';
    card.onclick = () => {
        window.currentAdData = ad;
        renderDetailModalContent(ad);
        navigateTo('detail');
    };

    const photos = Array.isArray(ad.photos) ? ad.photos : [];
    const imgHtml = photos.length > 0
        ? `<img class="ad-image" src="${photos[0]}" alt="${escapeHtml(ad.title)}">`
        : `<div class="ad-image-placeholder">📷</div>`;

    card.innerHTML = `
        <div class="ad-image-container">${imgHtml}</div>
        <div class="ad-info">
            <div class="ad-title">${escapeHtml(ad.title)}</div>
            <div class="ad-price">${escapeHtml(ad.price)}</div>
            <div class="ad-city">📍 ${escapeHtml(ad.city)}</div>
        </div>`;
    return card;
}

// ============================================================
// BOTTOM NAV VISIBILITY
// ============================================================

function hideBottomNav() {
    const nav = document.getElementById('bottomNav');
    if (nav) nav.classList.add('hidden');
}

function showBottomNav() {
    const nav = document.getElementById('bottomNav');
    if (nav) nav.classList.remove('hidden');
}

// ============================================================
// CREATE / EDIT MODAL
// ============================================================

function openCreateModal(editAd = null) {
    editingAdId = editAd ? editAd.id : null;

    const titleEl = document.getElementById('createModalTitle');
    const btnEl = document.getElementById('submitAdBtn');
    if (titleEl) titleEl.textContent = editAd ? 'Редактировать объявление' : 'Новое объявление';
    if (btnEl) btnEl.textContent = editAd ? 'Сохранить' : 'Создать';

    if (editAd) {
        document.getElementById('adTitle').value = editAd.title || '';
        document.getElementById('adPrice').value = editAd.price || '';
        document.getElementById('adCity').value = editAd.city || '';
        document.getElementById('adCategory').value = editAd.category || '';
        document.getElementById('adDesc').value = editAd.description || '';
        selectedPhotos = Array.isArray(editAd.photos) ? [...editAd.photos] : [];
    } else {
        selectedPhotos = [];
        document.getElementById('adTitle').value = '';
        document.getElementById('adPrice').value = '';
        document.getElementById('adCity').value = '';
        document.getElementById('adCategory').value = '';
        document.getElementById('adDesc').value = '';
    }

    resetPhotoSlots();
    updateDescCounter();

    document.getElementById('createModal').classList.add('active');
    hideBottomNav();
    tg.BackButton.show();
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
}

function closeCreateModal() {
    const modal = document.getElementById('createModal');
    if (modal) modal.classList.remove('active');

    const current = getCurrentScreenId();
    if (mainTabs.includes(current)) showBottomNav();

    editingAdId = null;
    updateTelegramBackButton();
}

function updateDescCounter() {
    const input = document.getElementById('adDesc');
    const counter = document.getElementById('descCounter');
    if (input && counter) counter.textContent = input.value.length;
}

// ============================================================
// PHOTOS
// ============================================================

function resetPhotoSlots() {
    for (let i = 0; i < 4; i++) {
        const slot = document.getElementById('photoSlot' + i);
        if (!slot) continue;

        if (i < selectedPhotos.length) {
            updatePhotoSlot(i, selectedPhotos[i]);
        } else {
            slot.innerHTML = '<span class="add-icon">+</span>';
            slot.style.display = 'flex';
            slot.onclick = () => addPhoto(i);
        }
    }
}

function addPhoto(index) {
    const input = document.getElementById('photoInput');
    if (!input) return;
    input.dataset.index = index;
    input.click();
}

function handlePhotoSelect(event) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const remaining = 4 - selectedPhotos.length;
    if (remaining <= 0) {
        tg.showAlert('Максимум 4 фотографии');
        event.target.value = '';
        return;
    }

    const toProcess = Array.from(files).slice(0, remaining);
    let done = 0;

    toProcess.forEach(file => {
        compressImage(file, (dataUrl) => {
            selectedPhotos.push(dataUrl);
            updatePhotoSlot(selectedPhotos.length - 1, dataUrl);
            done++;
            if (done === toProcess.length) event.target.value = '';
        });
    });
}

function updatePhotoSlot(index, dataUrl) {
    const slot = document.getElementById('photoSlot' + index);
    if (!slot) return;
    slot.innerHTML = `<img src="${dataUrl}" alt="Photo"><button class="remove-btn" onclick="removePhoto(event, ${index})">✕</button>`;
    slot.onclick = null;
}

function removePhoto(event, index) {
    event.stopPropagation();
    selectedPhotos.splice(index, 1);
    resetPhotoSlots();
}

// ============================================================
// SUBMIT (POST / PUT через API)
// ============================================================

async function createAd() {
    const title = document.getElementById('adTitle').value.trim();
    const price = document.getElementById('adPrice').value.trim();
    const city = document.getElementById('adCity').value.trim();
    const category = document.getElementById('adCategory').value;
    const desc = document.getElementById('adDesc').value.trim();

    if (!title || !price || !city || !category || selectedPhotos.length === 0) {
        tg.showAlert('Заполните все поля и добавьте хотя бы одно фото');
        return;
    }

    const btn = document.getElementById('submitAdBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Сохранение...'; }

    const payload = {
        title, price, city, category,
        description: desc,
        photos: selectedPhotos.slice(0, 4)
    };

    try {
        if (editingAdId) {
            await updateAdApi(editingAdId, payload);
        } else {
            await createAdApi(payload);
        }

        // Очистка формы
        selectedPhotos = [];
        resetPhotoSlots();
        document.getElementById('adTitle').value = '';
        document.getElementById('adPrice').value = '';
        document.getElementById('adCity').value = '';
        document.getElementById('adCategory').value = '';
        document.getElementById('adDesc').value = '';

        closeCreateModal();
        await renderAds();

        // Если были в детальной карточке — обновляем её
        const detail = document.getElementById('detailModal');
        if (detail && detail.classList.contains('active') && editingAdId) {
            const updated = adsCache.find(a => String(a.id) === String(editingAdId));
            if (updated) {
                window.currentAdData = updated;
                renderDetailModalContent(updated);
            }
        }

        if (!editingAdId) switchTab('home', 0);
        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');

    } catch (e) {
        console.error('Ошибка сохранения объявления:', e);
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = editingAdId ? 'Сохранить' : 'Создать'; }
        editingAdId = null;
    }
}

// ============================================================
// DETAIL MODAL
// ============================================================

function renderDetailModalContent(ad) {
    const photos = Array.isArray(ad.photos) ? ad.photos : [];

    document.getElementById('detailTitle').textContent = ad.title || '';
    document.getElementById('detailPrice').textContent = ad.price || '';
    document.getElementById('detailCity').textContent = '📍 ' + (ad.city || '');

    const descEl = document.getElementById('detailDesc');
    if (ad.description && ad.description.trim() !== '') {
        descEl.textContent = ad.description + (ad.category ? `\nКатегория: ${ad.category}` : '');
        descEl.style.display = 'block';
    } else {
        descEl.style.display = 'none';
    }

    document.getElementById('detailSellerName').textContent = ad.userName || 'Продавец';

    const avatarEl = document.getElementById('detailSellerAvatar');
    if (ad.userPhoto) {
        avatarEl.innerHTML = `<img src="${ad.userPhoto}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;">`;
    } else {
        avatarEl.innerHTML = '👤';
    }

    const settings = document.getElementById('detailSettingsContainer');
    if (settings) {
        settings.style.display = String(ad.userId) === String(currentUser.id) ? 'block' : 'none';
    }

    closeSettingsMenu();
    updateFavoriteButtonState(ad.id);

    const track = document.getElementById('carouselTrack');
    const dots = document.getElementById('carouselDots');
    track.innerHTML = '';
    dots.innerHTML = '';
    currentCarouselIndex = 0;
    track.style.transform = 'translateX(0)';

    if (photos.length === 0) {
        track.innerHTML = '<div class="carousel-slide"><div class="ad-image-placeholder" style="height:300px;">📷</div></div>';
        return;
    }

    photos.forEach((photo, i) => {
        const slide = document.createElement('div');
        slide.className = 'carousel-slide';
        slide.innerHTML = `<img src="${photo}" alt="Photo ${i + 1}">`;
        slide.querySelector('img').onclick = (e) => {
            e.stopPropagation();
            openFullscreenViewer(photo);
        };
        track.appendChild(slide);

        const dot = document.createElement('button');
        dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
        dot.onclick = () => goToSlide(i);
        dots.appendChild(dot);
    });
}

function goToSlide(index) {
    const track = document.getElementById('carouselTrack');
    if (!track) return;
    track.style.transform = `translateX(-${index * 100}%)`;
    currentCarouselIndex = index;
    document.querySelectorAll('.carousel-dot').forEach((d, i) => d.classList.toggle('active', i === index));
}

// ============================================================
// FAVORITES & SHARE (localStorage — пользовательские настройки)
// ============================================================

function toggleFavorite() {
    const ad = window.currentAdData;
    if (!ad) return;

    let favs = loadFavorites().map(String);
    const id = String(ad.id);
    const idx = favs.indexOf(id);

    if (idx === -1) {
        favs.push(id);
        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
    } else {
        favs.splice(idx, 1);
        if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
    }

    saveFavorites(favs);
    updateFavoriteButtonState(id);
    renderFavorites();
}

function updateFavoriteButtonState(adId) {
    const btn = document.getElementById('btnFavorite');
    if (!btn) return;
    const favs = loadFavorites().map(String);
    btn.classList.toggle('favorite-active', favs.includes(String(adId)));
}

function shareAd() {
    const ad = window.currentAdData;
    if (!ad) return;
    const link = `${window.location.origin}/?ad=${ad.id}`;

    if (navigator.clipboard) {
        navigator.clipboard.writeText(link)
            .then(() => showToast('Ссылка скопирована'))
            .catch(() => showToast('Ссылка скопирована'));
    } else {
        showToast('Ссылка скопирована');
    }
}

// ============================================================
// SETTINGS GEAR
// ============================================================

function toggleSettingsMenu() {
    const btn = document.getElementById('settingsGearBtn');
    if (btn) btn.classList.toggle('active');
}

function closeSettingsMenu() {
    const btn = document.getElementById('settingsGearBtn');
    if (btn) btn.classList.remove('active');
}

function editCurrentAd() {
    const ad = window.currentAdData;
    if (!ad) return;
    closeSettingsMenu();
    openCreateModal(ad);
}

async function deleteCurrentAdFromDetail() {
    const ad = window.currentAdData;
    if (!ad) return;

    if (!confirm('Удалить это объявление?')) return;

    try {
        await deleteAdApi(ad.id);
        closeSettingsMenu();
        goBack();
        await renderAds();
        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');
    } catch (e) {
        console.error('Ошибка удаления:', e);
    }
}

// ============================================================
// CONTACT SELLER (чаты пока в localStorage)
// ============================================================

function contactSeller() {
    const ad = window.currentAdData;
    if (!ad) return;

    currentAdForChat = ad;
    const chats = loadChats();
    let chat = chats.find(c => String(c.adId) === String(ad.id) && String(c.sellerId) === String(ad.userId));

    if (!chat) {
        chat = {
            id: 'chat_' + Date.now(),
            adId: ad.id,
            adTitle: ad.title,
            sellerId: ad.userId,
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
// CAROUSEL SWIPE (делегирование — элементы создаются динамически)
// ============================================================

(function initCarouselSwipe() {
    let startX = 0;
    let endX = 0;

    document.addEventListener('touchstart', (e) => {
        const carousel = e.target.closest && e.target.closest('#detailCarousel');
        if (!carousel) return;
        startX = e.changedTouches[0].screenX;
        endX = startX;
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        const carousel = e.target.closest && e.target.closest('#detailCarousel');
        if (!carousel) return;

        endX = e.changedTouches[0].screenX;
        const diff = startX - endX;
        const total = document.querySelectorAll('.carousel-slide').length;

        if (Math.abs(diff) > 50) {
            if (diff > 0 && currentCarouselIndex < total - 1) goToSlide(currentCarouselIndex + 1);
            else if (diff < 0 && currentCarouselIndex > 0) goToSlide(currentCarouselIndex - 1);
        }
    }, { passive: true });
})();

// Счётчик описания — делегирование, чтобы не падать при загрузке файла
document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'adDesc') updateDescCounter();
});