import { escapeHtml, icon, reveal } from './ui.js';
import { filterTitles, spaceNames, vocalNames } from './filter-help.js';

const sections = [
  ['home', 'Главная', 'house'],
  ['games', 'Карточки игр', 'library'],
  ['programs', 'Программы', 'list-ordered'],
  ['principles', 'Принципы', 'book-open'],
  ['methods', 'Приёмы', 'users-round'],
  ['feedback', 'Входящие сообщения', 'inbox'],
];
const levelNames = ['Если все умеют', 'Если не все умеют', 'Учимся с нуля', 'Углубленный разбор'];

export function renderAdmin() {
  return `<section class="page-heading"><h1>Панель администратора</h1>
    <p>Деморежим. Материалы доступны только для чтения. Внести изменения можно только через Git.</p></section>
    <div class="admin-layout">
      <nav class="admin-tabs" aria-label="Разделы панели">${sections.map(([key, label, image]) =>
        `<button type="button" data-tab="${key}" aria-controls="admin-content">${icon(image)}${label}</button>`).join('')}</nav>
      <div class="admin-content" id="admin-content"></div>
    </div>`;
}

function field(name, label, value, rows) {
  const data = escapeHtml(value);
  const attributes = `name="${name}" readonly placeholder="Не указано"`;
  return rows
    ? `<label class="wide">${label}<textarea ${attributes} rows="${data ? rows : 1}">${data}</textarea></label>`
    : `<label>${label}<input ${attributes} value="${data}"></label>`;
}

function levels(values, prefix = '') {
  return `<div class="editor-fields">${levelNames.map((label, index) =>
    field(`${prefix}level${index + 1}`, label, values?.[index], 6)).join('')}</div>`;
}

function variantRow(variant) {
  return `<div class="variant-row">
    ${field('variantName', 'Название варианта', variant.name, 1)}
    ${field('variantDescription', 'Описание варианта', variant.description, 4)}
    <details class="script-key"><summary>Уровни описания варианта</summary>
      ${levels(variant.levels, 'variant-')}
    </details>
  </div>`;
}

function gameFields(game) {
  return `${field('name', 'Название', game.name, 1)}
    ${game.alternateNames?.length ? field('alternateNames', 'Другие названия', game.alternateNames.join(', '), 1) : ''}
    ${field('summary', 'Краткое описание', game.summary, 3)}
    ${field('age', 'Возраст от, лет', game.age)}
    ${field('maxAge', 'Возраст до, лет', game.maxAge)}
    ${field('minPlayers', 'Минимум участников', game.minPlayers)}
    ${field('maxPlayers', 'Максимум участников', game.maxPlayers)}
    ${field('space', filterTitles.space, spaceNames[game.space])}
    ${field('vocal', filterTitles.vocal, vocalNames[game.vocal])}
    ${field('activity', filterTitles.activity + ' (1–5)', game.activity)}
    ${field('contact', filterTitles.contact + ' (1–5)', game.contact)}
    ${field('props', 'Реквизит', game.props, 1)}
    ${field('draft', 'Черновик', game.draft ? 'Да' : 'Нет')}
    ${field('audio', 'Аудиозапись', game.audio || 'Нет записи', 1)}
    <fieldset class="edit-order wide"><legend>Уровни описания</legend>${levels(game.levels)}</fieldset>
    <fieldset class="edit-order wide"><legend>Варианты игры</legend>
      ${game.variants?.length ? game.variants.map(variantRow).join('') : '<p>Вариантов нет.</p>'}
    </fieldset>`;
}

function programFields(program, games) {
  const order = (program.gameIds ?? []).map(id =>
    `<li>${escapeHtml(games.find(game => game.id === id)?.name || id)}</li>`).join('');
  return `${field('name', 'Название', program.name, 2)}
    ${field('ageLabel', 'Возрастная группа', program.ageLabel)}
    ${field('description', 'Описание', program.description, 4)}
    <fieldset class="edit-order wide"><legend>Порядок игр</legend>
      ${order ? `<ol id="editor-order">${order}</ol>` : '<p>В программе пока нет игр.</p>'}
    </fieldset>`;
}

function entryFields(section, entry, content) {
  if (section === 'games') return gameFields(entry);
  if (section === 'programs') return programFields(entry, content.games ?? []);
  return `${field('title', 'Заголовок', entry.title, 2)}
    ${section === 'methods' ? field('task', 'Задача', entry.task, 1) + field('methodName', 'Название приёма', entry.methodName, 2) : ''}
    ${field('text', 'Текст', entry.text, 10)}`;
}

export function bindAdmin(root, content) {
  const panel = root.querySelector('.admin-content');
  const buttons = root.querySelectorAll('.admin-tabs [data-tab]');

  function display(section) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.tab === section));
    if (section === 'feedback') {
      panel.innerHTML = '<h2>Входящие сообщения</h2><p class="empty">В деморежиме сообщения не собираются и не отображаются.</p>';
      return;
    }
    const items = content[section] ?? [];
    if (!items.length) {
      panel.innerHTML = '<p class="empty">В этом разделе пока нет записей.</p>';
      return;
    }

    panel.innerHTML = `<label class="editor-select">Запись<select id="admin-entry">
      ${items.map((item, index) => `<option value="${index}">${escapeHtml(item.name || item.title || 'Без названия')}</option>`).join('')}
      </select></label><div class="editor-fields"></div>`;
    const choice = panel.querySelector('#admin-entry');
    const fields = panel.querySelector('.editor-fields');
    function showEntry() {
      fields.innerHTML = entryFields(section, items[choice.selectedIndex], content);
    }
    choice.addEventListener('change', showEntry);
    showEntry();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      display(button.dataset.tab);
      reveal(panel);
      panel.scrollIntoView({ block: 'nearest' });
    });
  }
  display('games');
}
