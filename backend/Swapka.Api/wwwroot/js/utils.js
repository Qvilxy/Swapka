// js/utils.js

// Ключи для LocalStorage
const ADS_KEY = 'swapka_ads';
const THEME_KEY = 'swapka_theme';
const CHATS_KEY = 'swapka_chats';
const REVIEWS_KEY = 'swapka_reviews';
const FAVORITES_KEY = 'swapka_favorites';

// --- DATA MANAGEMENT ---
function loadAds() {
    try { 
        const data = localStorage.getItem(ADS_KEY); 
        return data ? JSON.parse(data) : []; 
    } catch (e) { 
        return []; 
    }
}

function saveAds(ads) {
    try { 
        localStorage.setItem(ADS_KEY, JSON.stringify(ads)); 
    } catch (e) { 
        throw e; 
    }
}

function loadChats() {
    try { 
        const data = localStorage.getItem(CHATS_KEY); 
        return data ? JSON.parse(data) : []; 
    } catch (e) { 
        return []; 
    }
}

function saveChats(chats) {
    try { 
        localStorage.setItem(CHATS_KEY, JSON.stringify(chats)); 
    } catch (e) {}
}

function loadTheme() { 
    return localStorage.getItem(THEME_KEY); 
}

function saveTheme(theme) { 
    localStorage.setItem(THEME_KEY, theme); 
}

function loadReviews() {
    try { 
        const data = localStorage.getItem(REVIEWS_KEY); 
        return data ? JSON.parse(data) : {}; 
    } catch (e) { 
        return {}; 
    }
}

function saveReviews(reviews) {
    try { 
        localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews)); 
    } catch (e) {}
}

function loadFavorites() {
    try { 
        const data = localStorage.getItem(FAVORITES_KEY); 
        return data ? JSON.parse(data) : []; 
    } catch (e) { 
        return []; 
    }
}

function saveFavorites(favs) {
    try { 
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs)); 
    } catch (e) {}
}

// --- UTILS ---
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function compressImage(file, callback) {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = function(event) {
        const img = new Image();
        img.src = event.target.result;
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const MAX_WIDTH = 800;
            let width = img.width, height = img.height;
            
            if (width > height) { 
                if (width > MAX_WIDTH) { 
                    height *= MAX_WIDTH / width; 
                    width = MAX_WIDTH; 
                } 
            } else { 
                if (height > MAX_WIDTH) { 
                    width *= MAX_WIDTH / height; 
                    height = MAX_WIDTH; 
                } 
            }
            
            canvas.width = width; 
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);
            callback(canvas.toDataURL('image/jpeg', 0.7));
        }
    }
}

function formatLastSeen(lastActiveTimestamp) {
    if (!lastActiveTimestamp) return 'Был(а) недавно';
    const now = Date.now();
    const diff = now - lastActiveTimestamp;
    
    if (diff < 5 * 60 * 1000) return 'В сети';
    
    const minutes = Math.floor(diff / (60 * 1000));
    const hours = Math.floor(diff / (60 * 60 * 1000));
    
    if (minutes < 60) return `Был(а) ${minutes} мин. назад`;
    else if (hours < 24) return `Был(а) ${hours} ч. назад`;
    else return `Был(а) ${Math.floor(hours/24)} дн. назад`;
}

function getCheckmarksSVG(status, isSent) {
    if (!isSent) return '';
    if (status === 'sent') {
        return `<svg viewBox="0 0 24 24" fill="none" class="check-gray"><path d="M20 6L9 17l-5-5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (status === 'delivered') {
        return `<svg viewBox="0 0 24 24" fill="none" class="check-gray"><path d="M18 6L7 17l-5-5" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 6L11 17" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (status === 'read') {
        return `<svg viewBox="0 0 24 24" fill="none" class="check-blue"><path d="M18 6L7 17l-5-5" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 6L11 17" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    return '';
}

function showToast(message) {
    const toast = document.getElementById('toastNotification');
    const text = document.getElementById('toastText');
    if(toast && text) {
        text.textContent = message;
        toast.classList.add('visible');
        setTimeout(() => {
            toast.classList.remove('visible');
        }, 2000);
    }
}