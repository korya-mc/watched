// Не знаю будет ли кто-то это зачем-то читать, но не кокайте кокшу, только бобылей!
// ГЛОБАЛЬНЫЕ ДАННЫЕ
let allMovies = [];
let currentSearch = '';
let currentSource = 'all';
let currentGenre = 'all';
let collections = {};
let activeModalCollection = null;
let alphaActiveTimer = null;
let alphaHintPlayed = false;
let alphaHintCancel = null;

// НАСТРОЙКИ, ЧТОБЫ НЕ ЗАБЫТЬ, А ТО СТАРЫЙ УЖЕ
// Порог сворачивания ссылок:
// 0 — сворачивать всегда
// 2 — сворачивать, если ссылок > 2
// 999 — никогда не сворачивать
const COLLAPSE_THRESHOLD = 2;
// Сворачивать в меню «Ссылки», если у одного источника больше 1 ссылки (например, Telegram 1 и Telegram 2)
const COLLAPSE_MULTIPLE_SAME_SOURCE = true;
// Сколько жанров показывать в карточке (остальные в +N)
const MAX_VISIBLE_GENRES = 2;
// Префикс ссылки для пометки «ПОДПИСКА» (проверяется без http(s):// и www.)
const SUBSCRIPTION_URL_PREFIX = 'boosty.to/korya_mc/posts/';
// Показывать «ПОДПИСКА» только если у фильма нет ссылок на Telegram
const SUBSCRIPTION_ONLY_WITHOUT_TELEGRAM = true;

// ИКОНКИ ДЛЯ ИНТЕРФЕЙСА
const ICONS = {
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  telegram: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.9 4.6c.3-1.2-.5-1.7-1.5-1.3L2.7 10.1c-1.2.5-1.2 1.2-.2 1.5l4.5 1.4 10.5-6.6c.5-.3.9-.1.6.2l-8.5 7.7-.3 4.6c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l2.8-14.3z"/></svg>`,
  boosty: `<svg viewBox="1 1 22 22" fill="currentColor" aria-hidden="true"><path d="M7.7 2L4.1 14.5C2.7 19.41 5.24 22.01 9.1 22L11.6 15.6H9L12.9 2H7.7ZM15.15 7L12.9 12.75H15.5L9.1 22C16.09 21.74 20.3 16.3 20.28 12.3C20.24 9.65 18.64 7.27 15.15 7Z"/></svg>`,
  empty: `<svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M8.5 11h5"/></svg>`,
  arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`
};

// ИНИЦИАЛИЗАЦИЯ-ИЯ-ИЯ-ИЯ
document.addEventListener('DOMContentLoaded', async () => {
  initSearchControls();
  initCustomSelects();
  initScrollTopButton();

  try {
    console.log('Начинаю загрузку movies.json...');
    const res = await fetch('movies.json');
    console.log('Статус ответа:', res.status);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    const text = await res.text();
    console.log('Первые 200 символов ответа:', text.substring(0, 200));
    const data = JSON.parse(text);
    console.log('JSON распарсен. Фильмов:', data.movies ? data.movies.length : 0);
    allMovies = data.movies || [];
    const lastModified = res.headers.get('Last-Modified');
    displayUpdatedDate(lastModified);
    buildCollections();
    render();
    populateGenreFilter();
  } catch (err) {
    console.error('Ошибка загрузки:', err);
    const statsEl = document.getElementById('stats');
    if (statsEl) {
      statsEl.innerHTML = `⚠️ Ошибка: ${escapeHtml(err.message)}`;
    }
  }
});

// ПОСТРОЕНИЕ КОЛЛЕКЦИЙ
function buildCollections() {
  collections = {};
  allMovies.forEach(m => {
    if (m.collection) {
      if (!collections[m.collection]) {
        collections[m.collection] = {
          title: m.collection,
          posterUrl: m.posterUrl,
          films: []
        };
      }
      collections[m.collection].films.push(m);
    }
  });
  Object.values(collections).forEach(c => {
    c.films.sort((a, b) => (a.year || 9999) - (b.year || 9999));
  });
}

// ФИЛЬТРЫ ПО ИСТОЧНИКУ И ЖАНРУ
function getUniqueGenres() {
  const genresSet = new Set();
  allMovies.forEach(m => {
    if (Array.isArray(m.genres)) {
      m.genres.forEach(g => {
        if (g) genresSet.add(g);
      });
    }
  });
  return Array.from(genresSet).sort((a, b) => a.localeCompare(b, 'ru'));
}

function populateGenreFilter() {
  const optionsContainer = document.getElementById('genreOptions');
  if (!optionsContainer) return;
  const genres = getUniqueGenres();
  const allOption = '<div class="select-option active" data-value="all">Все жанры</div>';
  const genreOptions = genres.map(g =>
    `<div class="select-option" data-value="${escapeAttr(g)}">${escapeHtml(capitalizeFirstLetter(g))}</div>`
  ).join('');
  optionsContainer.innerHTML = allOption + genreOptions;
}

function matchesFilters(film) {
  return matchesAllFilters(film);
}

// КАСТОМНЫЕ ДРОП(ДАУНЫ)
function initCustomSelects() {
  document.querySelectorAll('.select-toggle').forEach(toggle => {
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const select = toggle.closest('.custom-select');
      closeAllSelects(select);
      select.classList.toggle('open');
    });
  });

  document.addEventListener('click', (e) => {
    const option = e.target.closest('.select-option');
    if (option) {
      e.stopPropagation();
      const select = option.closest('.custom-select');
      selectOption(select, option);
      return;
    }
    if (!e.target.closest('.custom-select')) {
      closeAllSelects();
    }
  });
}

function selectOption(select, option) {
  const value = option.dataset.value;
  const filterType = select.dataset.filter;
  const valueSpan = select.querySelector('.select-value');
  select.querySelectorAll('.select-option').forEach(opt => {
    opt.classList.remove('active');
  });
  option.classList.add('active');
  valueSpan.textContent = option.textContent;
  select.classList.remove('open');
  if (filterType === 'source') {
    currentSource = value;
  } else if (filterType === 'genre') {
    currentGenre = value;
  }
  applyAllFilters();
}

function closeAllSelects(except = null) {
  document.querySelectorAll('.custom-select.open').forEach(select => {
    if (select !== except) {
      select.classList.remove('open');
    }
  });
}

// АЛФАВИТНЫЙ УКАЗАТЕЛЬ, АБВГДЕЙК-А - ЭТО ВЕСЁЛАЯ ИГРА
const RUSSIAN_ALPHABET = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й', 'К', 'Л', 'М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф', 'Х', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я'];
const ENGLISH_ALPHABET = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];
const ALL_LETTERS = [...RUSSIAN_ALPHABET, ...ENGLISH_ALPHABET];

function getGroupKey(title) {
  if (!title) return '#';
  const firstChar = title.trim().charAt(0).toUpperCase();
  if (ALL_LETTERS.includes(firstChar)) {
    return firstChar;
  }
  return '#';
}

function groupFilmsByLetter(films) {
  const groups = {};
  films.forEach(film => {
    const key = getGroupKey(film.title);
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(film);
  });
  const sortedKeys = Object.keys(groups).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return ALL_LETTERS.indexOf(a) - ALL_LETTERS.indexOf(b);
  });
  return sortedKeys.map(key => ({
    letter: key,
    films: groups[key].sort((a, b) => a.title.localeCompare(b.title, 'ru'))
  }));
}

// АЛФАВИТНАЯ НАВИГАЦИЯ
function updateAlphabetScrollFades() {
  const nav = document.getElementById('alphabetNav');
  if (!nav) return;
  const track = nav.querySelector('.alphabet-track');
  if (!track) {
    nav.classList.remove('can-scroll-left', 'can-scroll-right');
    return;
  }
  const maxScroll = track.scrollWidth - track.clientWidth;
  if (maxScroll <= 2) {
    nav.classList.remove('can-scroll-left', 'can-scroll-right');
    return;
  }
  nav.classList.toggle('can-scroll-left', track.scrollLeft > 4);
  nav.classList.toggle('can-scroll-right', track.scrollLeft < maxScroll - 4);
}

function playAlphabetSwipeHint() {
  if (alphaHintPlayed) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const nav = document.getElementById('alphabetNav');
  const track = nav ? nav.querySelector('.alphabet-track') : null;
  if (!track) return;
  const maxScroll = track.scrollWidth - track.clientWidth;
  if (maxScroll <= 12) return;

  alphaHintPlayed = true;
  let cancelled = false;
  let rafId = null;

  const cancel = () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    track.removeEventListener('touchstart', cancel);
    track.removeEventListener('pointerdown', cancel);
    track.removeEventListener('wheel', cancel);
  };

  alphaHintCancel = cancel;
  track.addEventListener('touchstart', cancel, { passive: true, once: true });
  track.addEventListener('pointerdown', cancel, { passive: true, once: true });
  track.addEventListener('wheel', cancel, { passive: true, once: true });

  const distance = Math.min(56, maxScroll);
  const startDelay = 650;
  const outDuration = 480;
  const holdDuration = 180;
  const backDuration = 520;

  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  setTimeout(() => {
    if (cancelled || track.scrollLeft > 2) {
      cancel();
      return;
    }
    const startTime = performance.now();
    const step = now => {
      if (cancelled) return;
      const elapsed = now - startTime;
      if (elapsed < outDuration) {
        track.scrollLeft = distance * easeOutCubic(elapsed / outDuration);
      } else if (elapsed < outDuration + holdDuration) {
        track.scrollLeft = distance;
      } else if (elapsed < outDuration + holdDuration + backDuration) {
        const t = (elapsed - outDuration - holdDuration) / backDuration;
        track.scrollLeft = distance * (1 - easeInOutCubic(t));
      } else {
        track.scrollLeft = 0;
        updateAlphabetScrollFades();
        cancel();
        return;
      }
      updateAlphabetScrollFades();
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }, startDelay);
}

function scrollToLetter(letter) {
  const group = document.getElementById('letter-group-' + encodeURIComponent(letter));
  if (group) {
    if (alphaHintCancel) alphaHintCancel();
    group.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const nav = document.getElementById('alphabetNav');
    const track = nav ? (nav.querySelector('.alphabet-track') || nav) : null;
    let activeBtn = null;
    document.querySelectorAll('#alphabetNav .alpha-btn').forEach(btn => {
      const isMatch = btn.dataset.letter === letter;
      btn.classList.toggle('active', isMatch);
      if (isMatch) activeBtn = btn;
    });
    if (alphaActiveTimer) {
      clearTimeout(alphaActiveTimer);
    }
    alphaActiveTimer = setTimeout(() => {
      document.querySelectorAll('#alphabetNav .alpha-btn.active').forEach(btn => {
        btn.classList.remove('active');
      });
      alphaActiveTimer = null;
    }, 2000);
    if (track && activeBtn && track.scrollWidth > track.clientWidth) {
      const targetLeft = activeBtn.offsetLeft - (track.clientWidth - activeBtn.offsetWidth) / 2;
      track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }
}

function renderAlphabetNav() {
  const nav = document.getElementById('alphabetNav');
  if (!nav) return;
  const hasGroup = letter => Boolean(document.getElementById('letter-group-' + encodeURIComponent(letter)));
  const ruAndSpecial = ['#', ...RUSSIAN_ALPHABET].filter(hasGroup);
  const enLetters = ENGLISH_ALPHABET.filter(hasGroup);

  if (ruAndSpecial.length === 0 && enLetters.length === 0) {
    nav.innerHTML = '';
    nav.classList.remove('can-scroll-left', 'can-scroll-right');
    return;
  }

  const renderBtn = letter =>
    `<button class="alpha-btn" type="button" data-letter="${escapeAttr(letter)}" onclick="scrollToLetter('${escapeJsString(letter)}')">${escapeHtml(letter)}</button>`;

  const parts = [];
  if (ruAndSpecial.length > 0) {
    parts.push(ruAndSpecial.map(renderBtn).join(''));
  }
  if (ruAndSpecial.length > 0 && enLetters.length > 0) {
    parts.push('<span class="alpha-divider" role="separator" aria-orientation="vertical"></span>');
  }
  if (enLetters.length > 0) {
    parts.push(enLetters.map(renderBtn).join(''));
  }

  nav.innerHTML = `<div class="alphabet-track">${parts.join('')}</div>`;
  const track = nav.querySelector('.alphabet-track');
  if (track) {
    track.addEventListener('scroll', updateAlphabetScrollFades, { passive: true });
  }
  requestAnimationFrame(() => {
    updateAlphabetScrollFades();
    playAlphabetSwipeHint();
  });
}

// ПРОВЕРКА ФИЛЬТРОВ
function matchesSourceAndGenre(film) {
  if (currentSource === 'telegram') {
    if (normalizeLinks(film.links?.telegram).length === 0) return false;
  } else if (currentSource === 'boosty') {
    if (normalizeLinks(film.links?.boosty).length === 0) return false;
  }
  if (currentGenre !== 'all') {
    if (!normalizeLinks(film.genres).includes(currentGenre)) return false;
  }
  return true;
}

function matchesAllFilters(film) {
  if (currentSearch) {
    const q = normalizeText(currentSearch);
    const titleMatch = normalizeText(film.title).includes(q);
    const originalMatch = normalizeText(film.titleOriginal || '').includes(q);
    if (!titleMatch && !originalMatch) return false;
  }
  return matchesSourceAndGenre(film);
}

// СБОР ЭЛЕМЕНТОВ
function collectionMatchesFilters(c) {
  if (currentGenre === 'all' && currentSource === 'all') return true;
  return c.films.some(f => matchesSourceAndGenre(f));
}

function collectItems() {
  const items = [];
  const normalizedQuery = currentSearch ? normalizeText(currentSearch) : '';
  Object.values(collections).forEach(c => {
    if (normalizedQuery) {
      const collectionMatch = normalizeText(c.title).includes(normalizedQuery);
      const matchingFilms = c.films.filter(f =>
        normalizeText(f.title).includes(normalizedQuery) ||
        normalizeText(f.titleOriginal || '').includes(normalizedQuery)
      );
      const filmsMatch = matchingFilms.length > 0;
      let filmsToExtract = [];
      if (collectionMatch) {
        filmsToExtract = c.films;
      } else if (filmsMatch) {
        filmsToExtract = matchingFilms;
      }
      filmsToExtract.forEach(f => {
        if (matchesSourceAndGenre(f)) {
          items.push({ type: 'movie', data: f, title: f.title });
        }
      });
    } else {
      if (collectionMatchesFilters(c)) {
        items.push({ type: 'collection', data: c, title: c.title });
      }
    }
  });
  allMovies.filter(m => !m.collection).forEach(m => {
    if (matchesAllFilters(m)) {
      items.push({ type: 'movie', data: m, title: m.title });
    }
  });
  return items;
}

// ГРУППИРОВКА И РЕНДЕР ЕДИНОЙ ЛЕНТЫ
function groupItemsByLetter(items) {
  const groups = {};
  items.forEach(item => {
    const key = getGroupKey(item.title);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });
  const sortedKeys = Object.keys(groups).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return ALL_LETTERS.indexOf(a) - ALL_LETTERS.indexOf(b);
  });
  return sortedKeys.map(key => ({
    letter: key,
    items: groups[key].sort((a, b) => a.title.localeCompare(b.title, 'ru'))
  }));
}

function renderGroupedItems(items) {
  if (items.length === 0) {
    return `
      <div class="empty-message">
        <div class="empty-content">
          ${ICONS.empty}
          <div class="empty-title">Ничего не найдено</div>
          <div class="empty-hint">Попробуйте изменить запрос или сбросить фильтры</div>
        </div>
      </div>
    `;
  }
  const groups = groupItemsByLetter(items);
  return groups.map(group => `
    <div class="letter-group" id="letter-group-${encodeURIComponent(group.letter)}">
      <h3 class="letter-header"><span class="letter-badge">${group.letter === '#' ? '#' : escapeHtml(group.letter)}</span></h3>
      <div class="grid">
        ${group.items.map(item =>
          item.type === 'collection'
            ? renderCollectionCard(item.data)
            : filmCard(item.data)
        ).join('')}
      </div>
    </div>
  `).join('');
}

// СТАТИСТИКА
function updateStats(items) {
  let moviesCount = 0;
  items.forEach(item => {
    if (item.type === 'movie') {
      moviesCount++;
    } else if (item.type === 'collection') {
      moviesCount += item.data.films.length;
    }
  });
  const statsEl = document.getElementById('stats');
  if (statsEl) {
    statsEl.innerHTML = `Всего на странице: <strong>${moviesCount}</strong> шт.`;
  }
}

// ФУНКЦИЯ РЕНДЕРА
function render() {
  const items = collectItems();
  const gridEl = document.getElementById('moviesGrid');
  if (gridEl) {
    gridEl.innerHTML = renderGroupedItems(items);
  }
  renderAlphabetNav();
  updateStats(items);
}

function applyAllFilters() {
  render();
}

// ПРОВЕРКА ПОДПИСКИ (BOOSTY POSTS БЕЗ TELEGRAM)
function isSubscriptionLink(url) {
  if (!url || typeof url !== 'string') return false;
  const normalized = url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '');
  return normalized.startsWith(SUBSCRIPTION_URL_PREFIX);
}

function isSubscriptionFilm(film) {
  const tgLinks = normalizeLinks(film.links?.telegram);
  if (SUBSCRIPTION_ONLY_WITHOUT_TELEGRAM && tgLinks.length > 0) {
    return false;
  }
  const boostyLinks = normalizeLinks(film.links?.boosty);
  return boostyLinks.some(isSubscriptionLink);
}

function isSubscriptionCollection(c) {
  return Array.isArray(c.films) && c.films.length > 0 && c.films.every(isSubscriptionFilm);
}

function renderSubscriptionBadge(isSubscription) {
  return isSubscription ? '<span class="badge badge-sub">ПОДПИСКА</span>' : '';
}

// КАРТОЧКА ФИЛЬМА
function filmCard(m) {
  const genresHtml = renderGenres(m.genres);
  const linksData = {
    telegram: normalizeLinks(m.links?.telegram),
    boosty: normalizeLinks(m.links?.boosty)
  };
  const totalLinks = linksData.telegram.length + linksData.boosty.length;
  const linksSection = renderLinksSection(m, linksData, totalLinks);
  const subBadgeHtml = renderSubscriptionBadge(isSubscriptionFilm(m));
  return `
    <div class="card">
      <div class="poster-wrap">
        <div class="poster-fallback">${escapeHtml(m.title)}</div>
        <img src="${escapeAttr(m.posterUrl)}" alt="${escapeAttr(m.title)}" loading="lazy"
             onerror="this.style.display='none'">
        ${subBadgeHtml}
      </div>
      <div class="card-info">
        <h3>${escapeHtml(m.title)}</h3>
        <p class="meta">${m.year || '—'}</p>
        ${genresHtml}
        ${linksSection}
      </div>
    </div>
  `;
}

// ЖАНРЫ
function renderGenres(genres) {
  const list = normalizeLinks(genres);
  if (list.length === 0) {
    return '<div class="genres"></div>';
  }
  const visible = list.slice(0, MAX_VISIBLE_GENRES);
  const hidden = list.length - MAX_VISIBLE_GENRES;
  const tags = visible.map(g => `<span class="genre-tag">${escapeHtml(g)}</span>`).join('');
  const more = hidden > 0 ? `<span class="genre-tag more">+${hidden}</span>` : '';
  return `<div class="genres">${tags}${more}</div>`;
}

// СЕКЦИЯ ССЫЛОК
function renderLinksSection(m, linksData, totalLinks) {
  if (totalLinks === 0) return '';
  const filmId = m.id || ('kp-' + (m.kinopoiskId || Math.random().toString(36).slice(2, 11)));
  const popoverId = 'popover-' + filmId;
  const hasTg = linksData.telegram.length > 0;
  const hasBoosty = linksData.boosty.length > 0;
  const hasBoth = hasTg && hasBoosty;
  const hasMultipleInOneSource = linksData.telegram.length > 1 || linksData.boosty.length > 1;
  const shouldCollapse =
    totalLinks > COLLAPSE_THRESHOLD ||
    (COLLAPSE_MULTIPLE_SAME_SOURCE && COLLAPSE_THRESHOLD < 999 && hasMultipleInOneSource);
  if (shouldCollapse) {
    const popoverClass = hasBoth ? 'links-popover two-cols' : 'links-popover';
    const previewBadges = `
      <span class="links-preview-icons" aria-hidden="true">
        ${hasTg ? `<span class="service-dot tg" title="Telegram">${ICONS.telegram}</span>` : ''}
        ${hasBoosty ? `<span class="service-dot boosty" title="Boosty">${ICONS.boosty}</span>` : ''}
      </span>
    `;
    return `
      <div class="links-popover-wrap">
        <button class="links-toggle" type="button" onclick="toggleLinksPopover('${escapeJsString(popoverId)}', event)">
          ${previewBadges}
          <span>Ссылки (${totalLinks})</span>
        </button>
        <div class="${popoverClass}" id="${escapeAttr(popoverId)}">
          ${renderLinksColumns(linksData)}
        </div>
      </div>
    `;
  }
  const gridClass = hasBoth ? 'links-grid' : 'links-grid single';
  return `<div class="${gridClass}">${renderLinksColumns(linksData)}</div>`;
}

// КОЛОНКИ ССЫЛОК
function renderLinksColumns(linksData) {
  const tgHtml = linksData.telegram.length > 0
    ? `<div class="links-col">
         ${linksData.telegram.map((url, i) => `
           <a class="link-btn tg" href="${escapeAttr(url)}" target="_blank" rel="noopener">
             ${ICONS.telegram}
             <span>${linksData.telegram.length > 1 ? 'Telegram ' + (i + 1) : 'Telegram'}</span>
           </a>
         `).join('')}
       </div>`
    : '';
  const bsHtml = linksData.boosty.length > 0
    ? `<div class="links-col">
         ${linksData.boosty.map((url, i) => `
           <a class="link-btn boosty" href="${escapeAttr(url)}" target="_blank" rel="noopener">
             ${ICONS.boosty}
             <span>${linksData.boosty.length > 1 ? 'Boosty ' + (i + 1) : 'Boosty'}</span>
           </a>
         `).join('')}
       </div>`
    : '';
  return tgHtml + bsHtml;
}

// СВОРАЧИВАНИЕ / РАСКРЫТИЕ ССЫЛОК
function closeAllPopovers(exceptId = null) {
  document.querySelectorAll('.links-popover.open').forEach(p => {
    if (p.id !== exceptId) {
      p.classList.remove('open', 'align-left', 'align-right');
      const parentCard = p.closest('.card');
      if (parentCard) parentCard.classList.remove('popover-active');
    }
  });
}

function toggleLinksPopover(id, event) {
  event.stopPropagation();
  const popover = document.getElementById(id);
  if (!popover) return;
  const isOpen = popover.classList.contains('open');
  closeAllPopovers(id);

  const parentCard = popover.closest('.card');
  if (isOpen) {
    popover.classList.remove('open', 'align-left', 'align-right');
    if (parentCard) parentCard.classList.remove('popover-active');
    return;
  }

  popover.classList.remove('align-left', 'align-right');
  popover.classList.add('open');
  if (parentCard) parentCard.classList.add('popover-active');

  const modalContainer = popover.closest('.modal-content');
  const bounds = modalContainer
    ? modalContainer.getBoundingClientRect()
    : { left: 0, right: window.innerWidth };
  const rect = popover.getBoundingClientRect();

  if (rect.left < bounds.left + 12) {
    popover.classList.add('align-left');
  } else if (rect.right > bounds.right - 12) {
    popover.classList.add('align-right');
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.links-popover-wrap')) {
    closeAllPopovers();
  }
});

// МОДАЛКА КОЛЛЕКЦИИ, САМ В ШОКЕ, ЧТО ЭТО ТАК НАЗЫВАЕТСЯ
function updateModalLayout(filmsCount) {
  const modalContent = document.querySelector('.modal-content');
  const modalGrid = document.getElementById('modalGrid');
  if (!modalContent || !modalGrid) return;

  if (window.innerWidth <= 600) {
    modalContent.style.width = '';
    modalGrid.style.gridTemplateColumns = '';
    return;
  }

  const cardWidth = 215;
  const gap = 16;
  const padding = 48;
  const maxColsByScreen = Math.max(1, Math.floor((window.innerWidth - 64) / (cardWidth + gap)));
  const cols = Math.max(1, Math.min(filmsCount, maxColsByScreen, 6));
  const width = cols * cardWidth + (cols - 1) * gap + padding;
  modalContent.style.width = width + 'px';
  modalGrid.style.gridTemplateColumns = `repeat(${cols}, ${cardWidth}px)`;
}

function openCollection(title) {
  const c = collections[title];
  if (!c) return;
  activeModalCollection = c;
  const modalGrid = document.getElementById('modalGrid');
  const modalTitle = document.getElementById('modalTitle');
  if (modalTitle) modalTitle.textContent = c.title;
  if (modalGrid) modalGrid.innerHTML = c.films.map(filmCard).join('');
  updateModalLayout(c.films.length);
  const modal = document.getElementById('collectionModal');
  if (modal) modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const modal = document.getElementById('collectionModal');
  if (modal) {
    modal.classList.remove('open');
  }
  activeModalCollection = null;
  document.body.style.overflow = '';
}

window.addEventListener('resize', () => {
  if (activeModalCollection) {
    updateModalLayout(activeModalCollection.films.length);
  }
  updateAlphabetScrollFades();
});

document.addEventListener('click', (e) => {
  const modal = document.getElementById('collectionModal');
  if (modal && e.target === modal) {
    closeModal();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    closeAllSelects();
    closeAllPopovers();
  }
});

// ПОИСК
function normalizeText(text) {
  if (!text) return '';
  return String(text)
    .normalize('NFC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9\s]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function applySearch(query) {
  currentSearch = query || '';
  const input = document.getElementById('searchInput');
  if (input) {
    input.value = currentSearch;
    syncSearchWrapState(input);
  }
  applyAllFilters();
}

function renderCollectionCard(c) {
  const genresHtml = renderGenres(getCollectionGenres(c));
  const countText = getFilmsCountText(c.films.length);
  const subBadgeHtml = renderSubscriptionBadge(isSubscriptionCollection(c));
  return `<div class="card collection-card" onclick="openCollection('${escapeJsString(c.title)}')">
    <div class="poster-wrap">
      <div class="poster-fallback">${escapeHtml(c.title)}</div>
      <img src="${escapeAttr(c.posterUrl)}" alt="${escapeAttr(c.title)}" loading="lazy" onerror="this.style.display='none'">
      ${subBadgeHtml}
      <span class="badge">${c.films.length}</span>
      <div class="stacked-posters">
        ${c.films.slice(0, 3).map(f => `<img src="${escapeAttr(f.posterUrl)}" alt="" onerror="this.style.display='none'">`).join('')}
      </div>
    </div>
    <div class="card-info">
      <h3>${escapeHtml(c.title)}</h3>
      <p class="meta">${countText}</p>
      ${genresHtml}
      <div class="collection-open-btn" aria-hidden="true">Открыть</div>
    </div>
  </div>`;
}

function syncSearchWrapState(input) {
  if (!input) return;
  const wrap = input.closest('.search-wrap');
  const hasValue = input.value.length > 0;
  if (wrap) {
    wrap.classList.toggle('has-value', hasValue);
  }
  const clearBtn = document.getElementById('searchClear');
  if (clearBtn) {
    clearBtn.setAttribute('aria-hidden', hasValue ? 'false' : 'true');
    clearBtn.tabIndex = hasValue ? 0 : -1;
  }
}

function clearSearch() {
  const input = document.getElementById('searchInput');
  if (!input) return;
  input.value = '';
  currentSearch = '';
  syncSearchWrapState(input);
  applyAllFilters();
  input.focus();
}

function initSearchControls() {
  const searchInput = document.getElementById('searchInput');
  const searchClear = document.getElementById('searchClear');
  if (searchInput) {
    if (!searchInput.hasAttribute('enterkeyhint')) {
      searchInput.setAttribute('enterkeyhint', 'search');
    }
    syncSearchWrapState(searchInput);
    const onInputChange = () => {
      currentSearch = searchInput.value;
      syncSearchWrapState(searchInput);
      applyAllFilters();
    };
    searchInput.addEventListener('input', onInputChange);
    searchInput.addEventListener('change', onInputChange);
    window.addEventListener('pageshow', () => syncSearchWrapState(searchInput));

    // Скрываем мобильную клавиатуру по нажатию «Принять» / «Поиск» / Enter
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        searchInput.blur();
      }
    });

    const parentForm = searchInput.closest('form');
    if (parentForm) {
      parentForm.addEventListener('submit', (e) => {
        e.preventDefault();
        searchInput.blur();
      });
    }

    // Скрываем мобильную клавиатуру при скролле страницы вниз/вверх
    let focusScrollY = window.scrollY;
    let touchStartY = null;

    searchInput.addEventListener('focus', () => {
      focusScrollY = window.scrollY;
    });

    document.addEventListener('touchstart', (e) => {
      if (document.activeElement === searchInput && e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      } else {
        touchStartY = null;
      }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (document.activeElement !== searchInput || touchStartY === null || e.touches.length === 0) {
        return;
      }
      if (e.target.closest('.search-wrap')) return;
      if (Math.abs(e.touches[0].clientY - touchStartY) > 10) {
        searchInput.blur();
        touchStartY = null;
      }
    }, { passive: true });

    window.addEventListener('scroll', () => {
      if (document.activeElement === searchInput && Math.abs(window.scrollY - focusScrollY) > 15) {
        searchInput.blur();
      }
    }, { passive: true });
  }
  if (searchClear) {
    searchClear.addEventListener('click', () => {
      clearSearch();
    });
  }
}

// НАВЕРХ
function initScrollTopButton() {
  const scrollTopBtn = document.getElementById('scrollTopBtn');
  if (!scrollTopBtn) return;

  scrollTopBtn.innerHTML = ICONS.arrowUp;
  scrollTopBtn.setAttribute('aria-label', 'К началу страницы');
  scrollTopBtn.setAttribute('title', 'К началу');

  const toggleVisibility = () => {
    const isVisible = window.scrollY > 300;
    scrollTopBtn.classList.toggle('visible', isVisible);
    scrollTopBtn.setAttribute('aria-hidden', isVisible ? 'false' : 'true');
    scrollTopBtn.tabIndex = isVisible ? 0 : -1;
  };

  toggleVisibility();
  window.addEventListener('scroll', toggleVisibility, { passive: true });

  scrollTopBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ВСЯКОЕ, ТУДЫМ-СЮДЫМ
function displayUpdatedDate(lastModified) {
  const el = document.getElementById('updatedDate');
  if (!el) return;
  if (!lastModified) {
    el.style.display = 'none';
    return;
  }
  const date = new Date(lastModified);
  if (isNaN(date.getTime())) {
    el.style.display = 'none';
    return;
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  el.textContent = `Обновлено: ${day}.${month}.${year} • ${hours}:${minutes}`;
}

function normalizeLinks(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
}

function capitalizeFirstLetter(str) {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function getCollectionGenres(c) {
  const genresSet = new Set();
  c.films.forEach(f => {
    if (Array.isArray(f.genres)) {
      f.genres.forEach(g => {
        if (g) genresSet.add(g);
      });
    }
  });
  return Array.from(genresSet).sort((a, b) => a.localeCompare(b, 'ru'));
}

function getFilmsCountText(n) {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return `${n} фильмов`;
  const last = n % 10;
  if (last === 1) return `${n} фильм`;
  if (last >= 2 && last <= 4) return `${n} фильма`;
  return `${n} фильмов`;
}

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s) {
  return escapeHtml(s);
}

function escapeJsString(s) {
  if (s === null || s === undefined) return '';
  return escapeAttr(
    String(s)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
  );
}
