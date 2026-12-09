// js/ads.js
// ВАЖНО: переменные состояния (selectedPhotos, editingAdId, adsCache и др.) объявлены в core.js

// ============================================================
// CATEGORIES DATA (Avito Structure)
// ============================================================

const AVITO_CATEGORIES = {
    "Транспорт": [
        "Автомобили", "Мотоциклы и мототехника", "Грузовики и спецтехника",
        "Водный транспорт", "Запчасти и аксессуары", "Велосипеды", "Снегоходы"
    ],
    "Недвижимость": [
        "Квартиры", "Комнаты", "Дома, дачи, коттеджи", "Земельные участки",
        "Гаражи и машиноместа", "Коммерческая недвижимость"
    ],
    "Работа": ["Вакансии", "Резюме"],
    "Услуги": [
        "Предложение услуг", "Обучение, курсы", "Медицина, здоровье",
        "Красота, фитнес", "Транспорт, перевозки", "Строительство, ремонт"
    ],
    "Личные вещи": [
        "Одежда, обувь, аксессуары", "Детская одежда и обувь",
        "Часы и украшения", "Красота и здоровье"
    ],
    "Для дома и дачи": [
        "Бытовая техника", "Мебель и интерьер", "Посуда и товары для кухни",
        "Продукты питания", "Растения", "Ремонт и строительство"
    ],
    "Бытовая электроника": [
        "Аудио и видео", "Игры, приставки и программы", "Настольные компьютеры",
        "Ноутбуки", "Планшеты и электронные книги", "Телефоны", "Фототехника"
    ],
    "Хобби и отдых": [
        "Книги и журналы", "Коллекционирование", "Музыкальные инструменты",
        "Охота и рыбалка", "Спорт и отдых", "Путешествия"
    ],
    "Животные": [
        "Собаки", "Кошки", "Птицы", "Аквариум", "Другие животные", "Товары для животных"
    ],
    "Для бизнеса": [
        "Оборудование для бизнеса", "Расходные материалы", "Готовый бизнес"
    ]
};

function updateSubcategories() {
    const mainSelect = document.getElementById('adCategory');
    const subGroup = document.getElementById('subcategoryGroup');
    const subSelect = document.getElementById('adSubcategory');
    if (!mainSelect || !subGroup || !subSelect) return;

    const selectedCategory = mainSelect.value;
    subSelect.innerHTML = '<option value="">Выберите подкатегорию</option>';

    if (selectedCategory && AVITO_CATEGORIES[selectedCategory]) {
        AVITO_CATEGORIES[selectedCategory].forEach(sub => {
            const option = document.createElement('option');
            option.value = sub;
            option.textContent = sub;
            subSelect.appendChild(option);
        });
        subGroup.style.display = 'block';
    } else {
        subGroup.style.display = 'none';
    }
}

function initCategorySelects() {
    const mainSelect = document.getElementById('adCategory');
    if (!mainSelect) return;

    mainSelect.innerHTML = '<option value="">Выберите категорию</option>';
    Object.keys(AVITO_CATEGORIES).forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        mainSelect.appendChild(option);
    });

    const subGroup = document.getElementById('subcategoryGroup');
    if (subGroup) subGroup.style.display = 'none';
}

// ============================================================
// HELPERS
// ============================================================

function normalizePhotos(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [raw];
        } catch (e) {
            return [raw];
        }
    }
    return [];
}

function formatPriceText(raw) {
    const str = String(raw || '');
    const num = str.replace(/\D/g, '');
    if (num) return num.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
    return str.includes('₽') ? str : str + ' ₽';
}

const LOCATION_SVG = `<svg class="ad-city-icon" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;

// ============================================================
// DATA LAYER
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
    if (!grid) return;

    grid.innerHTML = '';
    const ads = await refreshAdsCache();
    let filtered = ads;

    if (filter.trim()) {
        const q = filter.toLowerCase().trim();
        filtered = ads.filter(a => (a.title || '').toLowerCase().includes(q));
    }

    // Применяем фильтры категории и города если они заданы
    const selCat = window.selectedCategory || '';
    const selSub = window.selectedSubcategory || '';
    const selCity = window.selectedCity || '';

    if (selCat) {
        if (selSub) {
            filtered = filtered.filter(a => (a.category || '') === `${selCat} / ${selSub}`);
        } else {
            filtered = filtered.filter(a => (a.category || '').startsWith(selCat));
        }
    }
    if (selCity) {
        filtered = filtered.filter(a => (a.city || '').toLowerCase() === selCity.toLowerCase());
    }

    filtered.forEach(ad => grid.appendChild(createAdCard(ad)));

    renderMyAds();
    renderFavorites();
    renderAdminStats();
}

function renderFavorites() {
    const grid = document.getElementById('favGrid');
    if (!grid) return;

    const favIds = loadFavorites().map(String);
    grid.innerHTML = '';
    adsCache
        .filter(ad => favIds.includes(String(ad.id)))
        .forEach(ad => grid.appendChild(createAdCard(ad)));
}

function renderMyAds() {
    const grid = document.getElementById('myAdsGrid');
    if (!grid) return;

    grid.innerHTML = '';
    const list = adsCache.filter(ad => String(ad.userId) === String(currentUser.id));
    grid.style.display = list.length ? 'grid' : 'none';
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

    const photos = normalizePhotos(ad.photos);
    const imgHtml = photos.length > 0
        ? `<img class="ad-image" src="${photos[0]}" alt="${escapeHtml(ad.title)}">`
        : `<div class="ad-image-placeholder">📷</div>`;

    card.innerHTML = `
        <div class="ad-image-container">${imgHtml}</div>
        <div class="ad-info">
            <div class="ad-title">${escapeHtml(ad.title)}</div>
            <div class="ad-price">${escapeHtml(formatPriceText(ad.price))}</div>
            <div class="ad-city">${LOCATION_SVG} ${escapeHtml(ad.city)}</div>
        </div>`;
    return card;
}

// ============================================================
// BOTTOM NAV VISIBILITY
// ============================================================

function hideBottomNav() {
    const nav = document.getElementById('bottomNav') || document.getElementById('nav-container');
    if (nav) nav.classList.add('hidden');
}

function showBottomNav() {
    const nav = document.getElementById('bottomNav') || document.getElementById('nav-container');
    if (nav) nav.classList.remove('hidden');
}

// ============================================================
// CREATE / EDIT MODAL
// ============================================================

function openCreateModal(editAd = null) {
    if (editAd && String(editAd.userId) !== String(currentUser.id)) {
        showToast('Нельзя редактировать чужое объявление');
        return;
    }

    editingAdId = editAd ? editAd.id : null;
    initCategorySelects();

    const titleEl = document.getElementById('createModalTitle');
    const btnEl = document.getElementById('submitAdBtn');
    if (titleEl) titleEl.textContent = editAd ? 'Редактировать объявление' : 'Новое объявление';
    if (btnEl) btnEl.textContent = editAd ? 'Сохранить' : 'Создать';

    if (editAd) {
        const t = document.getElementById('adTitle'); if (t) t.value = editAd.title || '';
        const p = document.getElementById('adPrice'); if (p) p.value = editAd.price || '';
        const c = document.getElementById('adCity'); if (c) c.value = editAd.city || '';

        const cat = document.getElementById('adCategory');
        const subCat = document.getElementById('adSubcategory');
        if (cat && editAd.category) {
            const parts = editAd.category.split(' / ');
            cat.value = parts[0] || editAd.category;
            updateSubcategories();
            if (subCat && parts[1]) subCat.value = parts[1];
        }

        const d = document.getElementById('adDesc'); if (d) d.value = editAd.description || '';
        selectedPhotos = normalizePhotos(editAd.photos);
    } else {
        selectedPhotos = [];
        const t = document.getElementById('adTitle'); if (t) t.value = '';
        const p = document.getElementById('adPrice'); if (p) p.value = '';
        const c = document.getElementById('adCity'); if (c) c.value = '';
        const cat = document.getElementById('adCategory'); if (cat) cat.value = '';
        const subGroup = document.getElementById('subcategoryGroup'); if (subGroup) subGroup.style.display = 'none';
        const d = document.getElementById('adDesc'); if (d) d.value = '';
    }

    resetPhotoSlots();
    updateDescCounter();

    const modal = document.getElementById('createModal');
    if (!modal) return;

    const detailModal = document.getElementById('detailModal');
    if (detailModal) detailModal.style.display = 'none';

    modal.classList.add('active');
    hideBottomNav();
    try { tg.BackButton.show(); } catch (e) {}
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('medium');
}

function closeCreateModal() {
    const modal = document.getElementById('createModal');
    if (modal) modal.classList.remove('active');

    const detailModal = document.getElementById('detailModal');
    if (detailModal && editingAdId) detailModal.style.display = 'block';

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
        showToast('Максимум 4 фотографии');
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
// SUBMIT
// ============================================================

async function createAd() {
    const title = document.getElementById('adTitle').value.trim();
    const price = document.getElementById('adPrice').value.trim();
    const city = document.getElementById('adCity').value.trim();
    const categoryMain = document.getElementById('adCategory').value;
    const categorySub = document.getElementById('adSubcategory').value;
    const fullCategory = categorySub ? `${categoryMain} / ${categorySub}` : categoryMain;
    const desc = document.getElementById('adDesc').value.trim();

    if (!title || !price || !city || !categoryMain || selectedPhotos.length === 0) {
        showToast('Заполните все поля и добавьте хотя бы одно фото');
        return;
    }

    if (editingAdId) {
        const original = adsCache.find(a => String(a.id) === String(editingAdId));
        if (original && String(original.userId) !== String(currentUser.id)) {
            showToast('Нельзя редактировать чужое объявление');
            return;
        }
    }

    const btn = document.getElementById('submitAdBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Сохранение...'; }

    const payload = {
        title,
        price,
        city,
        category: fullCategory,
        description: desc,
        photos: JSON.stringify(selectedPhotos.slice(0, 4)),
        userId: currentUser.id,
        userName: currentUser.firstName,
        userUsername: currentUser.username || null,
        userPhoto: currentUser.photoUrl || null
    };

    const wasEditing = editingAdId;

    try {
        if (wasEditing) {
            await updateAdApi(wasEditing, payload);
        } else {
            await createAdApi(payload);
        }

        selectedPhotos = [];
        resetPhotoSlots();
        const t = document.getElementById('adTitle'); if (t) t.value = '';
        const p = document.getElementById('adPrice'); if (p) p.value = '';
        const c = document.getElementById('adCity'); if (c) c.value = '';
        const cat = document.getElementById('adCategory'); if (cat) cat.value = '';
        const subGroup = document.getElementById('subcategoryGroup'); if (subGroup) subGroup.style.display = 'none';
        const d = document.getElementById('adDesc'); if (d) d.value = '';

        closeCreateModal();
        await renderAds();

        const detail = document.getElementById('detailModal');
        if (detail && detail.classList.contains('active') && wasEditing) {
            const updated = adsCache.find(a => String(a.id) === String(wasEditing));
            if (updated) {
                window.currentAdData = updated;
                renderDetailModalContent(updated);
            }
        }

        if (!wasEditing) switchTab('home', 0);
        if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred('success');

    } catch (e) {
        console.error('Ошибка сохранения объявления:', e);
        showToast('Не удалось сохранить объявление');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = wasEditing ? 'Сохранить' : 'Создать'; }
        editingAdId = null;
    }
}

// ============================================================
// DETAIL MODAL
// ============================================================

function renderDetailModalContent(ad) {
    const photos = normalizePhotos(ad.photos);
    const isOwner = String(ad.userId) === String(currentUser.id);

    const t = document.getElementById('detailTitle'); if (t) t.textContent = ad.title || '';

    const p = document.getElementById('detailPrice');
    if (p) p.textContent = formatPriceText(ad.price);

    const c = document.getElementById('detailCity');
    if (c) c.innerHTML = LOCATION_SVG + escapeHtml(ad.city || '');

    const descEl = document.getElementById('detailDesc');
    if (descEl) {
        if (ad.description && ad.description.trim() !== '') {
            descEl.textContent = ad.description + (ad.category ? `\nКатегория: ${ad.category}` : '');
            descEl.style.display = 'block';
        } else {
            descEl.style.display = 'none';
        }
    }

    const sn = document.getElementById('detailSellerName');
    if (sn) sn.textContent = ad.userName || 'Продавец';

    const settingsContainer = document.querySelector('.detail-settings-container');
    if (settingsContainer) {
        settingsContainer.style.display = isOwner ? 'block' : 'none';
    }

    const writeBtn = document.querySelector('.island-write-btn');
    if (writeBtn) {
        writeBtn.style.display = isOwner ? 'none' : 'block';
    }

    const avatarEl = document.getElementById('detailSellerAvatar');
    if (avatarEl) {
        renderAvatar(avatarEl, ad.userName, ad.userPhoto);

        if (ad.userId) {
            fetch(`/api/users/${ad.userId}`)
                .then(r => r.ok ? r.json() : null)
                .then(u => {
                    if (u && u.photo) {
                        renderAvatar(avatarEl, u.name || ad.userName, u.photo);
                    }
                })
                .catch(() => {});
        }
    }

    closeSettingsMenu();
    updateFavoriteButtonState(ad.id);

    const track = document.getElementById('carouselTrack');
    const dots = document.getElementById('carouselDots');
    if (track) track.innerHTML = '';
    if (dots) dots.innerHTML = '';
    currentCarouselIndex = 0;
    if (track) track.style.transform = 'translateX(0)';
    if (!track) return;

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
        if (dots) dots.appendChild(dot);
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
// FAVORITES & SHARE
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
    const ad = window.currentAdData;
    if (ad && String(ad.userId) !== String(currentUser.id)) {
        showToast('Это чужое объявление');
        return;
    }
    const btn = document.getElementById('settingsGearBtn');
    if (btn) btn.classList.toggle('active');
}

function closeSettingsMenu() {
    const btn = document.getElementById('settingsGearBtn');
    if (btn) btn.classList.remove('active');
}

// ============================================================
// EDIT / DELETE (только свои объявления)
// ============================================================

function editCurrentAd() {
    const ad = window.currentAdData;
    if (!ad) {
        showToast('Ошибка: данные не найдены');
        return;
    }
    if (String(ad.userId) !== String(currentUser.id)) {
        showToast('Нельзя редактировать чужое объявление');
        return;
    }
    closeSettingsMenu();
    openCreateModal(ad);
}

async function deleteCurrentAdFromDetail() {
    const ad = window.currentAdData;
    if (!ad) return;
    if (String(ad.userId) !== String(currentUser.id)) {
        showToast('Нельзя удалить чужое объявление');
        return;
    }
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
// CONTACT SELLER — ЧЕРЕЗ СЕРВЕР (SignalR)
// ============================================================

async function contactSeller() {
    const ad = window.currentAdData;
    if (!ad) {
        showToast('Объявление не найдено');
        return;
    }

    if (String(ad.userId) === String(currentUser.id)) {
        showToast('Это ваше объявление');
        return;
    }

    const adId = parseInt(ad.id, 10);
    const sellerId = parseInt(ad.userId, 10);

    if (!Number.isFinite(adId) || !Number.isFinite(sellerId)) {
        console.error('[contactSeller] Некорректные ID:', ad.id, ad.userId);
        showToast('Ошибка данных объявления');
        return;
    }

    if (typeof startChatWithSeller !== 'function') {
        console.error('[contactSeller] startChatWithSeller не найдена (chat.js не загружен?)');
        showToast('Чат недоступен');
        return;
    }

    await startChatWithSeller(
        adId,
        sellerId,
        ad.userName || 'Продавец',
        ad.userPhoto || ''
    );
}

// ============================================================
// CAROUSEL SWIPE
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

document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'adDesc') updateDescCounter();
});

// ============================================================
// EXPORT
// ============================================================

Object.assign(window, {
    refreshAdsCache,
    renderAds, renderFavorites, renderMyAds, renderAdminStats, createAdCard,
    hideBottomNav, showBottomNav,
    openCreateModal, closeCreateModal, updateDescCounter,
    resetPhotoSlots, addPhoto, handlePhotoSelect, updatePhotoSlot, removePhoto,
    createAd,
    renderDetailModalContent, goToSlide,
    toggleFavorite, updateFavoriteButtonState, shareAd,
    toggleSettingsMenu, closeSettingsMenu,
    editCurrentAd, deleteCurrentAdFromDetail,
    contactSeller,
    updateSubcategories, initCategorySelects,
    normalizePhotos, formatPriceText
});