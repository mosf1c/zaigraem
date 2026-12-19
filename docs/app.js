import { escapeHtml, icon, reveal } from './ui.js';
import { mountMethods } from './methods.js';
import { renderPlanner, bindPlanner } from './program.js';
import { renderAdmin, bindAdmin } from './admin.js';
import { bindHelpPopovers, choiceFilter, rangeFilter, spaceFilter, spaceNames, vocalNames } from './filter-help.js';

const main = document.querySelector('#main');
const header = document.querySelector('#site-header');
const footer = document.querySelector('#site-footer');
const siteName = 'Заиграем.рф';
new ResizeObserver(() => document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`)).observe(header);
const vkRecordings = {
  kurochka: 'https://vk.ru/audio264348085_456239148_39bbb946aac1edfacf',
  koza: 'https://vk.ru/audio264348085_456239146_1a71f80cecdd772e11',
  karavay: 'https://vk.ru/audio264348085_456239144_32419bab542e9b3e35',
};
const links = [
  ['home', 'Главная'], ['catalog', 'Каталог игр'], ['planner', 'Игровые программы'],
  ['principles', 'Принципы игры'], ['methods', 'Игровые методы и приёмы'], ['feedback', 'Обратная связь'],
];
const catalogDefaults = { search: '', minAge: '', maxAge: '', minPlayers: '', maxPlayers: '', space: '', activity: [], contact: [] };
let catalogFilters = { ...catalogDefaults };
let content;
let sampleAudio;
async function loadContent() {
  const response = await fetch('./content.json');
  if (!response.ok) throw new Error('Материалы сайта временно недоступны.');
  return response.json();
}

function assetUrl(value) {
  return /^audio\/[\w-]+\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(value ?? '') ? './' + value : '';
}

function currentRoute() {
  const [page, ...segments] = location.hash.slice(1).split('/');
  try { return [page || 'home', ...segments.map(decodeURIComponent)]; }
  catch { return [page || 'home']; }
}

function nav(active) {
  const brand = `<a class="brand" href="#home"><span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>${siteName}</span></a>`;
  header.innerHTML = `<div class="shell header-inner">${brand}
    <button class="menu-toggle button button-secondary" aria-controls="sections" aria-expanded="false">Меню</button>
    <nav id="sections" aria-label="Разделы сайта">${links.map(([key, title]) => `
    <a href="#${key}" ${active === key ? 'aria-current="page"' : ''}>${title}</a>`).join('')}</nav></div>`;
  footer.innerHTML = `<div class="shell footer-inner"><p>© ${siteName} · Материалы сайта — <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.ru" rel="license">CC BY-NC-ND 4.0</a></p><a href="#feedback">Обратная связь</a><a href="#admin">Панель администратора</a></div>`;
}

function setMenu(open, focus = false) {
  const toggle = header.querySelector('.menu-toggle');
  if (!toggle || toggle.getAttribute('aria-expanded') === String(open)) return;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? 'Закрыть' : 'Меню';
  if (focus) toggle.focus();
}
document.addEventListener('click', event => {
  const button = event.target.closest('.menu-toggle');
  if (button) setMenu(button.getAttribute('aria-expanded') !== 'true');
  else setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.querySelector('.menu-toggle[aria-expanded=true]')) setMenu(false, true);
});
header.addEventListener('focusout', event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
});
matchMedia('(max-width: 1080px)').addEventListener('change', () => setMenu(false));

function home() {
  const [intro, ...sections] = content.home ?? [];
  return `<section class="hero"><div class="hero-copy"><h1>Заиграем<em>.рф</em></h1>
    ${intro ? `<h2>${escapeHtml(intro.title)}</h2>${paragraphs(intro.text)}` : '<p>Подберите игры для своей группы и узнайте, как их провести.</p>'}
    </div><img class="hero-art" src="./home-brook.png" alt="Дети играют в «Ручеёк»" width="1254" height="1254"></section>
    <div class="home-description">${sections.filter(section => section.title !== 'Лицензия на материалы').map(section => `<section class="reading-section"><h2>${escapeHtml(section.title)}</h2><div>${paragraphs(section.text)}</div></section>`).join('')}</div>`;
}

function paragraphs(text) {
  return String(text ?? '').split(/\r?\n+/).filter(line => line.trim()).map(line => `<p>${escapeHtml(line)}</p>`).join('');
}

function playerCount(game) {
  return game.minPlayers != null && game.maxPlayers != null ? `${game.minPlayers}–${game.maxPlayers} человек` :
    game.minPlayers != null ? `От ${game.minPlayers} человек` : game.maxPlayers != null ? `До ${game.maxPlayers} человек` : '';
}

function ageRange(game) {
  if (game.age != null && game.maxAge != null) {
    const unit = { one: 'год', few: 'года', many: 'лет' }[new Intl.PluralRules('ru').select(game.maxAge)];
    return `${game.age === game.maxAge ? game.age : game.age + '–' + game.maxAge} ${unit}`;
  }
  const value = game.age ?? game.maxAge;
  return value == null ? '' : `${game.age != null ? 'От' : 'До'} ${value} ${value % 10 === 1 && value % 100 !== 11 ? 'года' : 'лет'}`;
}

function gameTags(game) {
  return [ageRange(game), playerCount(game), spaceNames[game.space] && `${spaceNames[game.space]} площадка`]
    .filter(Boolean).map(value => `<span class="tag">${escapeHtml(value)}</span>`).join('');
}

function catalog() {
  return `<section class="page-heading catalog-heading"><h1>Каталог игр</h1><p>Ищите по названию или описанию и выбирайте условия игры.</p>
    <div id="catalog-count" class="result-count" role="status"></div></section>
    <div class="catalog-layout"><aside class="filter-panel"><form id="catalog-filters">
      <div class="filter-title"><h2>Фильтры</h2><button class="text-link" type="reset">Сбросить</button></div>
      <label class="catalog-search"><span class="search-field">${icon('search')}<input type="search" aria-label="Поиск по названию или описанию" name="search" placeholder="Например, Каравай"></span></label>
      <button type="button" class="button button-secondary filter-toggle" aria-controls="catalog-conditions" aria-expanded="false">Показать фильтры</button>
      <div id="catalog-conditions">
      ${rangeFilter('age', 'minAge', 'maxAge')}
      ${rangeFilter('players', 'minPlayers', 'maxPlayers')}
      ${choiceFilter('activity')}
      ${choiceFilter('contact')}
      ${spaceFilter()}
      <p class="form-status" role="alert" id="catalog-error"></p></div>
    </form></aside><div class="catalog-grid" id="catalog-grid"></div></div>`;
}

function bindCatalog() {
  const form = main.querySelector('#catalog-filters');
  const grid = main.querySelector('#catalog-grid');
  const count = main.querySelector('#catalog-count');
  const normalize = text => text.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/\s+/gu, ' ').trim();
  const status = form.querySelector('.form-status');
  const toggle = form.querySelector('.filter-toggle');
  function showFilters(show) {
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = show ? 'Скрыть фильтры' : 'Показать фильтры';
  }
  toggle.addEventListener('click', () => showFilters(toggle.getAttribute('aria-expanded') !== 'true'));
  showFilters(Object.entries(catalogFilters).some(([key, value]) => key !== 'search' && value.length));
  const numbers = [...form.querySelectorAll('input[type=number]')];
  const sizes = Object.keys(spaceNames);
  const fitsRange = (min, max, availableMin, availableMax) => {
    if (min === '' && max === '') return true;
    return (availableMin == null || availableMin <= Number(min || max)) && (availableMax == null || availableMax >= Number(max || min));
  };
  function refresh() {
    const { search, minAge, maxAge, minPlayers, maxPlayers, space, activity, contact } = catalogFilters;
    for (const field of numbers) {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
    status.textContent = '';
    const invalid = numbers.find(field => !field.validity.valid);
    const inverted = (a, b) => a !== '' && b !== '' && Number(a) > Number(b);
    const rangeError = inverted(minAge, maxAge) ? 'maxAge' : inverted(minPlayers, maxPlayers) ? 'maxPlayers' : '';
    if (invalid || rangeError) {
      const field = invalid || form.elements[rangeError];
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', status.id);
      field.closest('fieldset').append(status);
      showFilters(true);
      status.textContent = invalid ? 'Укажите целое число от 1.'
        : rangeError === 'maxAge' ? 'Минимальный возраст превышает максимальный.' : 'Минимум участников превышает максимум.';
      count.textContent = '';
      grid.replaceChildren();
      return;
    }
    const term = normalize(search);
    const filtered = content.games.filter(game => {
      const descriptions = game.variants?.[0]?.levels ?? game.levels ?? [];
      const texts = [game.name, game.summary, ...descriptions,
        ...(game.alternateNames ?? []), ...(game.variants ?? []).flatMap(variant => [variant.name, variant.description, ...(variant.levels ?? [])])];
      return (!term || texts.some(value => value && normalize(value).includes(term)))
        && (!(minAge || maxAge) || game.age != null)
        && (!(minPlayers || maxPlayers) || (game.minPlayers != null && game.maxPlayers != null))
        && fitsRange(minAge, maxAge, game.age, game.maxAge)
        && fitsRange(minPlayers, maxPlayers, game.minPlayers, game.maxPlayers)
        && (!space || sizes.includes(game.space) && sizes.indexOf(space) >= sizes.indexOf(game.space))
        && (!activity.length || activity.includes(String(game.activity)))
        && (!contact.length || contact.includes(String(game.contact)));
    });
    count.textContent = `Найдено игр: ${filtered.length} из ${content.games.length}`;
    grid.innerHTML = filtered.map(game => `<a class="catalog-card" href="#game/${encodeURIComponent(game.id)}"><h2>${escapeHtml(game.name)}</h2>
      <p>${escapeHtml(game.summary || 'Описание готовится.')}</p><div class="tags">${gameTags(game)}${game.variants?.length > 1 ? `<span class="tag tag-variants">Вариантов: ${game.variants.length}</span>` : ''}</div></a>`).join('') || '<p class="empty">По этим условиям игр не найдено. Попробуйте изменить фильтры.</p>';
  }
  for (const field of form.querySelectorAll('input, select')) {
    if (field.type === 'checkbox') field.checked = catalogFilters[field.name].includes(field.value);
    else field.value = catalogFilters[field.name];
  }
  function update() {
    const data = new FormData(form);
    catalogFilters = Object.fromEntries(Object.keys(catalogDefaults).map(key => [key, Array.isArray(catalogDefaults[key]) ? data.getAll(key) : data.get(key)]));
    refresh();
    if (grid.childElementCount) reveal(grid, 4);
    const top = grid.getBoundingClientRect().top - header.offsetHeight - 16;
    if (top < 0 && getComputedStyle(form.parentElement).position === 'sticky') window.scrollBy(0, top);
  }
  form.addEventListener('input', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  form.addEventListener('reset', () => {
    catalogFilters = { ...catalogDefaults };
    requestAnimationFrame(() => { if (form.isConnected) update(); });
  });
  refresh();
}

const descriptionLevels = [
  ['Если все умеют', 'Реплики и песни для тех, кто уже знаком с игрой.'],
  ['Если не все умеют', 'Что сказать участникам, которые играют впервые.'],
  ['Учимся с нуля', 'Как подготовить площадку, провести и завершить игру. Здесь описаны действия, жесты и движения.'],
  ['Углубленный разбор', 'Смысл игры, ограничения, типичные трудности и различия между вариантами.'],
];

function scriptText(value) {
  return value.split(/(\[[^\[\]]*\]|\{[^{}]*\})/g).map((part, index) => {
    const text = escapeHtml(part);
    if (index % 2 === 0) return text;
    return `<span class="${part.startsWith('[') ? 'script-action' : 'script-speech'}">${text}</span>`;
  }).join('');
}

function gameCharacteristics(game) {
  const scale = value => value == null ? '' : `<span class="rating-dots" role="img" aria-label="${escapeHtml(value)} из 5">${[1, 2, 3, 4, 5].map(point => `<i ${point <= value ? 'class="filled"' : ''} aria-hidden="true"></i>`).join('')}</span>`;
  const space = spaceNames[game.space];
  const facts = [
    ['Возраст', escapeHtml(ageRange(game))],
    ['Участники', escapeHtml(playerCount(game))],
    ['Площадка', space ? `<button type="button" class="space-help" data-help="${game.space}" data-help-hover aria-expanded="false" aria-controls="site-help">${space}</button>` : ''],
    ['Реквизит', escapeHtml(game.props || 'Без реквизита')],
    ['Активность', scale(game.activity)],
    ['Тактильность', scale(game.contact)],
    ['Вокал', vocalNames[game.vocal]],
  ];
  return `<section class="filter-panel"><h2>${icon('sliders-horizontal')}Характеристики игры</h2><dl class="facts">${facts.filter(([, value]) => value)
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`;
}

function gamePage(game, variantIndex) {
  const audio = assetUrl(game.audio);
  const vkRecording = vkRecordings[game.id];
  const variants = game.variants ?? [];
  const variant = variants[variantIndex];
  const isMainVariant = !variant || variantIndex === 0;
  const variantLinks = variants.map((item, index) => `<a href="#game/${encodeURIComponent(game.id)}/${index + 1}" class="button button-secondary" ${index === variantIndex ? 'aria-current="page"' : ''}>${escapeHtml(item.name)}</a>`);
  const levels = variant?.levels ?? (isMainVariant ? game.levels : null) ?? [];
  const defaultLevel = Math.max(0, levels.findIndex(value => value.trim()));
  const back = gameOrigin === 'planner' ? 'Игровые программы' : 'Каталог игр';
  return `<a class="back-link" href="#${gameOrigin}">${icon('arrow-left')}${back}</a><div class="game-layout">
    <div class="game-title"><h1>${escapeHtml(game.name)}</h1>
    ${isMainVariant && game.summary ? `<p>${escapeHtml(game.summary)}</p>` : ''}
    ${variants.length ? `<section class="game-variants"><h2>Варианты игры</h2><nav class="actions" aria-label="Варианты игры">${variantLinks.join('')}</nav>${variant?.description ? `<p class="preline">${escapeHtml(variant.description)}</p>` : ''}</section>` : ''}</div>
    <aside class="game-aside">${gameCharacteristics(game)}
      <section class="audio-panel"><h2>${icon('headphones')}Аудиозапись</h2>${!audio && vkRecording
        ? `<a class="text-link" href="${vkRecording}" target="_blank" rel="noopener noreferrer">Слушать в VK ↗</a>`
        : `<p>${audio ? 'Запись к игре' : 'Демонстрационный звук · запись игры появится позже'}</p>
        <audio id="game-audio" aria-label="${audio ? 'Запись к игре' : 'Демонстрационный звук'}" controls preload="none" ${audio ? `src="${audio}"` : ''}></audio>`}</section>
      <a class="button button-secondary game-feedback" href="#feedback/${encodeURIComponent(game.id)}${variant ? '/' + (variantIndex + 1) : ''}">${icon('message-circle-question')}Задать вопрос или предложить правку</a></aside>
    <section class="game-levels"><h2>Уровень описания игры</h2>
      ${game.draft ? '<p class="draft-note">Черновик описания · ожидает утверждения</p>' : ''}
      <div class="level-tabs" role="tablist" aria-label="Уровни описания">${descriptionLevels.map(([label], index) => `<button type="button" role="tab" id="level-tab-${index}" aria-controls="level-content-${index}" aria-selected="${index === defaultLevel}" tabindex="${index === defaultLevel ? 0 : -1}">${label}</button>`).join('')}</div>
      ${descriptionLevels.map(([, hint], index) => {
      const text = levels[index];
        return `<div class="level-content" role="tabpanel" tabindex="0" id="level-content-${index}" aria-labelledby="level-tab-${index}" ${index === defaultLevel ? '' : 'hidden'}><p class="level-hint">${hint}</p>${text?.trim() ? `<div class="game-script">${scriptText(text)}</div>
        <details class="script-key"><summary>Как читать сценарий</summary><ul><li><span class="script-speech">{…}</span> — пример слов, которые можно произнести</li><li><span class="script-action">[…]</span> — действие или процесс во время игры</li>${game.id === 'karavay' ? '<li>* — место, с которого начинается следующий кон</li>' : ''}</ul></details>` : '<p class="empty">В разработке</p>'}</div>`;
      }).join('')}</section></div>`;
}

function bindGameLevels() {
  const tabList = main.querySelector('.level-tabs');
  const tabs = [...tabList.querySelectorAll('[role=tab]')];
  function activate(index) {
    for (const [position, tab] of tabs.entries()) {
      const selected = position === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    tabs[index].focus({ preventScroll: true });
  }
  tabList.addEventListener('click', event => {
    const index = tabs.indexOf(event.target.closest('[role=tab]'));
    if (index >= 0) activate(index);
  });
  tabList.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    const positions = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
    if (index >= 0 && Object.hasOwn(positions, event.key)) { event.preventDefault(); activate(positions[event.key]); }
  });
}

function demoAudioUrl() {
  if (sampleAudio) return sampleAudio;
  const sampleRate = 16000;
  const tones = [330, 392, 440, 392, 330, 294, 330, 261];
  const noteLength = 6400;
  const size = noteLength * tones.length * 2;
  const bytes = new ArrayBuffer(44 + size);
  const wav = new DataView(bytes);
  for (const [offset, word] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']]) {
    [...word].forEach((char, index) => wav.setUint8(offset + index, char.charCodeAt(0)));
  }
  for (const [offset, value] of [[4, 36 + size], [16, 16], [24, sampleRate], [28, sampleRate * 2], [40, size]]) wav.setUint32(offset, value, true);
  for (const [offset, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) wav.setUint16(offset, value, true);
  for (const [note, frequency] of tones.entries()) {
    for (let i = 0; i < noteLength; i += 1) {
      const envelope = Math.min(1, i / 300, (noteLength - i) / 2300);
      wav.setInt16(44 + (note * noteLength + i) * 2, 5000 * envelope * Math.sin(2 * Math.PI * frequency * i / sampleRate), true);
    }
  }
  sampleAudio = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  return sampleAudio;
}

const principleIcons = new Map([
  ['Свобода (добровольность)', 'feather'], ['Правила', 'scroll-text'], ['Цель (ценность)', 'target'],
  ['Равенство', 'scale'], ['Заражение', 'sparkles'], ['Народная культура', 'tree-deciduous'],
  ['Естественные потребности', 'heart'],
]);

function principlesPage() {
  const blocks = [
    { word: 'СПиЦы', letters: [['С', 'Свобода'], ['П', 'Правила'], ['Ц', 'Цель (ценность)']], note: 'Эти три признака помогают понять, состоялась ли игра.' },
    { word: 'РаЗНыЕ', letters: [['Р', 'Равенство'], ['З', 'Заражение'], ['Н', 'Народная культура'], ['Е', 'Естественные потребности']], note: 'Эти условия ведущий может создавать и поддерживать в ходе игры.' },
  ];
  return `<section class="page-heading"><h1>Принципы игры</h1></section>
    <div class="principles-layout"><div class="methods-list">${content.principles.map(item => `<details class="text-details"><summary>${icon(principleIcons.get(item.title) || 'book-open')}<span>${escapeHtml(item.title)}</span>${icon('chevron-right')}</summary><div>${paragraphs(item.text)}</div></details>`).join('') || '<p class="empty">Материалы готовятся.</p>'}</div>
      <aside class="mnemonic"><h2>Мнемоническое правило</h2><div class="mnemonic-groups">${blocks.map(({ word, letters, note }) => `<section class="mnemonic-group"><h3>${word}</h3><ul>${letters.map(([letter, meaning]) => `<li><b>${letter}</b><span>${meaning}</span></li>`).join('')}</ul><p>${note}</p></section>`).join('')}</div></aside></div>`;
}

function feedback(game, method, variantNumber) {
  const variant = game?.variants?.[variantNumber - 1];
  const subject = game ? variant?.name || game.name : method?.methodName || method?.title;
  const path = game ? '#game/' + encodeURIComponent(game.id) + (variant ? '/' + Number(variantNumber) : '')
    : method ? '#methods/' + encodeURIComponent(method.id || method.title) : '';
  const issues = 'https://github.com/mosf1c/zaigraem/issues';
  const create = new URL(issues + '/new');
  if (subject) create.searchParams.set('title', (game ? 'Игра «' : 'Приём «') + subject + '»');
  return `<section class="page-heading"><h1>Обратная связь</h1><p>Задайте вопрос или предложите правку в GitHub Issues.</p></section>
    <section class="form-card">
      ${subject ? `<p class="context-note">${game ? 'Игра' : 'Приём'} <a class="text-link" href="${path}">${escapeHtml(subject)}</a></p>` : ''}
      <p>Для отправки понадобится аккаунт GitHub. <strong>Обращение и ответы будут видны всем.</strong> Не указывайте личные данные.</p>
      <div class="actions">
        <a class="button button-primary" href="${escapeHtml(create.href)}" target="_blank" rel="noopener noreferrer">${icon('message-circle-question')}Написать на GitHub ↗</a>
        <a class="text-link" href="${issues}" target="_blank" rel="noopener noreferrer">Посмотреть обращения</a>
      </div>
    </section>`;
}

let currentPage;
let gameOrigin = 'catalog';
let returnPoint;
// Сохраняем именно ссылку в списке, в том числе внутри открытых альтернатив.
main.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#game/"]');
  if (!link || !['catalog', 'planner'].includes(currentPage) || event.ctrlKey || event.metaKey || event.shiftKey) return;
  returnPoint = {
    page: currentPage, href: link.hash, y: window.scrollY,
    index: [...main.querySelectorAll('a[href^="#game/"]')].indexOf(link),
  };
});

function render() {
  const [page, id, detail] = currentRoute();
  const game = content.games.find(item => item.id === id);
  const method = page === 'feedback' && id === 'method' ? content.methods.find(item => (item.id || item.title) === detail) : undefined;
  if (page === 'game') {
    gameOrigin = history.state?.gameOrigin ?? (['planner', 'catalog'].includes(currentPage) ? currentPage : gameOrigin);
    history.replaceState({ ...history.state, gameOrigin }, '');
  }
  currentPage = page;
  nav(page === 'game' ? gameOrigin : page);
  const title = page === 'game' ? game?.name : page === 'admin' ? 'Панель администратора' : links.find(([key]) => key === page)?.[1];
  document.title = page === 'home' ? siteName : `${title || 'Страница не найдена'} · ${siteName}`;
  if (page === 'home') main.innerHTML = home();
  else if (page === 'catalog') { main.innerHTML = catalog(); bindCatalog(); }
  else if (page === 'planner') { main.innerHTML = renderPlanner(content); bindPlanner(main, content); }
  else if (page === 'game' && game) {
    const requested = Number(detail) - 1;
    const variantIndex = Number.isInteger(requested) && game.variants?.[requested] ? requested : 0;
    main.innerHTML = gamePage(game, variantIndex);
    bindGameLevels();
    const player = main.querySelector('#game-audio');
    if (player && !assetUrl(game.audio)) player.src = demoAudioUrl();
  } else if (page === 'principles') main.innerHTML = principlesPage();
  else if (page === 'methods') { mountMethods(main, content.methods, id); }
  else if (page === 'feedback') {
    main.innerHTML = feedback(game, method, detail);
  }
  else if (page === 'admin') {
    main.innerHTML = renderAdmin();
    bindAdmin(main, content);
  } else main.innerHTML = '<section class="page-heading"><h1>Страница не найдена</h1><a class="text-link" href="#home">На главную →</a></section>';
}

bindHelpPopovers();
document.querySelector('#skip-link').addEventListener('click', event => { event.preventDefault(); main.focus(); });
history.scrollRestoration = 'manual';
window.addEventListener('hashchange', () => {
  if (!content) return;
  const previous = currentPage;
  window.scrollTo(0, 0);
  render();
  if (previous === 'game' && returnPoint?.page === currentPage) {
    const link = main.querySelectorAll('a[href^="#game/"]')[returnPoint.index];
    if (link?.hash === returnPoint.href) {
      window.scrollTo(0, returnPoint.y);
      link.focus({ preventScroll: true });
      return;
    }
  }
  reveal(main);
  main.focus({ preventScroll: true });
});
try {
  content = await loadContent();
  render();
} catch (error) {
  nav('');
  main.innerHTML = `<section class="page-heading"><h1>Не удалось открыть сайт</h1><p role="alert">${escapeHtml(error.message)}</p>
    <button class="button button-primary">Повторить попытку</button></section>`;
  main.querySelector('button').addEventListener('click', () => location.reload());
}
