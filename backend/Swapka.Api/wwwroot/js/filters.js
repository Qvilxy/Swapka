// js/filters.js

const RUSSIAN_CITIES = [
    "Москва", "Санкт-Петербург", "Новосибирск", "Екатеринбург", "Казань",
    "Нижний Новгород", "Челябинск", "Самара", "Омск", "Ростов-на-Дону",
    "Уфа", "Красноярск", "Воронеж", "Пермь", "Волгоград", "Краснодар",
    "Саратов", "Тюмень", "Тольятти", "Ижевск", "Барнаул", "Ульяновск",
    "Иркутск", "Хабаровск", "Ярославль", "Владивосток", "Махачкала",
    "Томск", "Оренбург", "Кемерово", "Новокузнецк", "Рязань", "Астрахань",
    "Набережные Челны", "Пенза", "Липецк", "Киров", "Чебоксары", "Тула",
    "Калининград", "Балашиха", "Курск", "Ставрополь", "Улан-Удэ", "Тверь",
    "Магнитогорск", "Сочи", "Иваново", "Брянск", "Белгород", "Сургут",
    "Владимир", "Нижний Тагил", "Чита", "Архангельск", "Симферополь",
    "Калуга", "Смоленск", "Волжский", "Якутск", "Саранск", "Череповец",
    "Курган", "Вологда", "Орёл", "Владикавказ", "Подольск", "Грозный",
    "Мурманск", "Тамбов", "Петрозаводск", "Стерлитамак", "Нижневартовск",
    "Кострома", "Новороссийск", "Йошкар-Ола", "Химки", "Таганрог",
    "Комсомольск-на-Амуре", "Сыктывкар", "Нальчик", "Нижнекамск", "Шахты",
    "Дзержинск", "Братск", "Орск", "Ангарск", "Энгельс", "Благовещенск",
    "Королёв", "Великий Новгород", "Старый Оскол", "Мытищи", "Псков",
    "Люберцы", "Южно-Сахалинск", "Бийск", "Прокопьевск", "Армавир",
    "Балаково", "Рыбинск", "Абакан", "Северодвинск", "Петропавловск-Камчатский",
    "Норильск", "Уссурийск", "Волгодонск", "Сызрань", "Новочеркасск",
    "Каменск-Уральский", "Златоуст", "Электросталь", "Альметьевск", "Салават",
    "Миасс", "Копейск", "Пятигорск", "Рубцовск", "Березники", "Коломна",
    "Майкоп", "Одинцово", "Ковров", "Хасавюрт", "Кисловодск", "Домодедово",
    "Нефтекамск", "Нефтеюганск", "Новочебоксарск", "Серпухов", "Дербент",
    "Черкесск", "Назрань", "Каспийск", "Щёлково", "Раменское", "Первоуральск",
    "Пушкино", "Невинномысск", "Димитровград", "Ессентуки", "Новомосковск",
    "Камышин", "Ногинск", "Жуковский", "Реутов", "Долгопрудный", "Октябрьский"
];

var activeFilter = null;
var selectedCategory = '';
var selectedSubcategory = '';
var selectedCity = '';
var expandedCategory = null;

function initFilters() {
    buildCategoryMenu();
    buildCityMenu();

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.filter-dropdown')) {
            closeAllFilters();
        }
    });

    const page = document.getElementById('pageHome');
    if (page) {
        let lastScroll = 0;
        page.addEventListener('scroll', () => {
            const current = page.scrollTop;
            const row = document.getElementById('filtersRow');
            if (!row) return;

            if (current > 40 && current > lastScroll) {
                row.classList.add('filters-hidden');
                closeAllFilters();
            } else if (current < lastScroll - 5 || current < 20) {
                row.classList.remove('filters-hidden');
            }
            lastScroll = current;
        }, { passive: true });
    }
}

// ============================================================
// МЕНЮ КАТЕГОРИЙ С ПОДКАТЕГОРИЯМИ
// ============================================================

function buildCategoryMenu() {
    const menu = document.getElementById('filterCategoryMenu');
    if (!menu) return;

    menu.innerHTML = '';

    // Пункт "Все категории"
    const allItem = document.createElement('div');
    allItem.className = 'filter-menu-item';
    allItem.textContent = 'Все категории';
    allItem.onclick = (e) => {
        e.stopPropagation();
        selectCategory('', '');
    };
    menu.appendChild(allItem);

    Object.keys(AVITO_CATEGORIES).forEach(cat => {
        const group = document.createElement('div');
        group.className = 'filter-category-group';

        // Заголовок категории со стрелкой
        const header = document.createElement('div');
        header.className = 'filter-menu-item filter-category-header';
        header.innerHTML = `
            <span class="filter-cat-name">${escapeHtml(cat)}</span>
            <svg class="filter-sub-chevron" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>`;

        header.onclick = (e) => {
            e.stopPropagation();
            toggleSubcategories(cat, group);
        };

        group.appendChild(header);

        // Подкатегории (скрыты по умолчанию)
        const subList = document.createElement('div');
        subList.className = 'filter-subcategory-list';

        // Пункт "Вся категория"
        const allSub = document.createElement('div');
        allSub.className = 'filter-menu-item filter-sub-item';
        allSub.textContent = 'Все в категории';
        allSub.onclick = (e) => {
            e.stopPropagation();
            selectCategory(cat, '');
        };
        subList.appendChild(allSub);

        AVITO_CATEGORIES[cat].forEach(sub => {
            const el = document.createElement('div');
            el.className = 'filter-menu-item filter-sub-item';
            el.textContent = sub;
            el.onclick = (e) => {
                e.stopPropagation();
                selectCategory(cat, sub);
            };
            subList.appendChild(el);
        });

        group.appendChild(subList);
        menu.appendChild(group);
    });
}

function toggleSubcategories(cat, group) {
    const isExpanded = group.classList.contains('expanded');

    // Закрываем все остальные
    document.querySelectorAll('.filter-category-group.expanded').forEach(g => {
        if (g !== group) g.classList.remove('expanded');
    });

    if (isExpanded) {
        group.classList.remove('expanded');
        expandedCategory = null;
    } else {
        group.classList.add('expanded');
        expandedCategory = cat;
        if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
    }
}

function selectCategory(cat, sub) {
    selectedCategory = cat;
    selectedSubcategory = sub;

    const label = document.getElementById('filterCategoryLabel');
    if (label) {
        if (sub) label.textContent = sub;
        else if (cat) label.textContent = cat;
        else label.textContent = 'Категория';
    }

    closeAllFilters();
    applyFilters();
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

// ============================================================
// МЕНЮ ГОРОДОВ
// ============================================================

function buildCityMenu() {
    const menu = document.getElementById('filterCityMenu');
    if (!menu) return;

    menu.innerHTML = '';

    const allItem = document.createElement('div');
    allItem.className = 'filter-menu-item';
    allItem.textContent = 'Все города';
    allItem.onclick = (e) => {
        e.stopPropagation();
        selectCity('');
    };
    menu.appendChild(allItem);

    RUSSIAN_CITIES.forEach(city => {
        const el = document.createElement('div');
        el.className = 'filter-menu-item';
        el.textContent = city;
        el.onclick = (e) => {
            e.stopPropagation();
            selectCity(city);
        };
        menu.appendChild(el);
    });
}

function selectCity(value) {
    selectedCity = value;
    const label = document.getElementById('filterCityLabel');
    if (label) label.textContent = value || 'Город';

    closeAllFilters();
    applyFilters();
    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred('light');
}

// ============================================================
// ОБЩЕЕ
// ============================================================

function toggleFilter(type) {
    const dropdown = document.getElementById(type === 'category' ? 'filterCategory' : 'filterCity');
    const other = document.getElementById(type === 'category' ? 'filterCity' : 'filterCategory');
    if (!dropdown) return;

    const isOpen = dropdown.classList.contains('open');

    if (other) other.classList.remove('open');

    if (isOpen) {
        dropdown.classList.remove('open');
        activeFilter = null;
    } else {
        dropdown.classList.add('open');
        activeFilter = type;
        if (tg.HapticFeedback) tg.HapticFeedback.selectionChanged();
    }
}

function closeAllFilters() {
    document.querySelectorAll('.filter-dropdown').forEach(d => d.classList.remove('open'));
    document.querySelectorAll('.filter-category-group.expanded').forEach(g => g.classList.remove('expanded'));
    activeFilter = null;
    expandedCategory = null;
}

function applyFilters() {
    const searchValue = document.getElementById('searchInput')?.value || '';
    renderAds(searchValue);
}

Object.assign(window, {
    initFilters,
    toggleFilter,
    closeAllFilters,
    selectCategory,
    selectCity,
    applyFilters,
    selectedCategory,
    selectedSubcategory,
    selectedCity
});