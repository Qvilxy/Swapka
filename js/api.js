// js/api.js

// Используем относительный путь, так как фронтенд и бэкенд теперь на одном порту
const API_BASE_URL = '/api';

// --- DTOs (Data Transfer Objects) ---
class AdDto {
    constructor(id, title, price, city, category, description, photos, userId, userName, userUsername, createdAt) {
        this.id = id;
        this.title = title;
        this.price = price;
        this.city = city;
        this.category = category;
        this.description = description;
        this.photos = photos; 
        this.userId = userId;
        this.userName = userName;
        this.userUsername = userUsername;
        this.createdAt = createdAt;
    }
}

class CreateAdRequest {
    constructor(title, price, city, category, description, photos, userId, userName, userUsername) {
        this.title = title;
        this.price = price;
        this.city = city;
        this.category = category;
        this.description = description;
        this.photos = photos;
        this.userId = userId;
        this.userName = userName;
        this.userUsername = userUsername;
    }
}

// --- API SERVICE ---

async function fetchAds() {
    try {
        const response = await fetch(`${API_BASE_URL}/ads`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        return data.map(ad => ({
            ...ad,
            photos: ad.photos ? JSON.parse(ad.photos) : [], 
            createdAt: new Date(ad.createdAt).getTime() 
        }));
    } catch (error) {
        console.error('Failed to fetch ads:', error);
        // showToast('Ошибка загрузки объявлений'); // Закомментировал, чтобы не спамить если сервер выключен
        return [];
    }
}

async function createAdApi(adData) {
    try {
        const request = new CreateAdRequest(
            adData.title,
            adData.price,
            adData.city,
            adData.category,
            adData.description,
            JSON.stringify(adData.photos), 
            currentUser.id,
            currentUser.firstName + (currentUser.lastName ? ' ' + currentUser.lastName : ''),
            currentUser.username
        );

        const response = await fetch(`${API_BASE_URL}/ads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request)
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const createdAd = await response.json();
        showToast('Объявление создано! ✅');
        return createdAd;
    } catch (error) {
        console.error('Failed to create ad:', error);
        showToast('Не удалось создать объявление');
        throw error;
    }
}

async function updateAdApi(id, adData) {
    try {
        const request = {
            title: adData.title,
            price: adData.price,
            city: adData.city,
            category: adData.category,
            description: adData.description,
            photos: JSON.stringify(adData.photos)
        };

        const response = await fetch(`${API_BASE_URL}/ads/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request)
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        showToast('Объявление обновлено! ✅');
    } catch (error) {
        console.error('Failed to update ad:', error);
        showToast('Не удалось обновить объявление');
        throw error;
    }
}

async function deleteAdApi(id) {
    try {
        const response = await fetch(`${API_BASE_URL}/ads/${id}`, {
            method: 'DELETE'
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        showToast('Объявление удалено');
    } catch (error) {
        console.error('Failed to delete ad:', error);
        showToast('Не удалось удалить объявление');
        throw error;
    }
}