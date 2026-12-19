import { icon, reducedMotion, transition } from './ui.js';

const normalize = value => String(value ?? '').toLowerCase().replaceAll('ё', 'е').replace(/\s+/gu, ' ').trim();
const methodKey = method => method.id || method.title;
const methodName = method => method.methodName || method.title;

export function groupMethods(methods, query = '') {
  const groups = new Map();
  const term = normalize(query);
  for (const method of methods) {
    const task = method.task || method.title;
    if (!groups.has(task)) groups.set(task, { task, items: [] });
    if (!term || [task, methodName(method), method.text].some(value => normalize(value).includes(term))) {
      groups.get(task).items.push(method);
    }
  }
  return [...groups.values()].filter(group => group.items.length);
}

// Привязка к ID сохраняется при переименовании, поиске и смене порядка приёмов.
const art = [
  ['gather-the-circle', 'users-round', 'dance', 50],
  ['start-the-program', 'circle-play', 'beginnings', 1],
  ['welcome-a-player', 'user-round-plus', 'beginnings', 49],
  ['get-attention', 'ear', 'beginnings', 98],
  ['ask-for-volunteers counting-rhyme appoint-the-first-player', 'hand', 'playing', 1],
  ['bow', 'repeat-2', 'playing', 50],
  ['tempo voice-pitch smile', 'gauge', 'playing', 98],
  ['last-three-rounds', 'flag', 'endings', 0],
  ['check-in', 'messages-square', 'endings', 49],
  ['stop-the-game', 'circle-stop', 'endings', 99],
];
const scenes = new Map();
for (const [ids, symbol, sheet, position] of art) {
  const scene = { symbol, src: './methods-' + sheet + '.png', position };
  for (const id of ids.split(' ')) scenes.set(id, scene);
}

export function taskScene(items) {
  return items.map(item => scenes.get(item.id)).find(Boolean) ?? { symbol: 'book-open' };
}

// Сохраняем авторские абзацы. Длинные блоки делим только между предложениями.
const sentences = Intl.Segmenter && new Intl.Segmenter('ru', { granularity: 'sentence' });
function renderText(target, text) {
  const fragment = document.createDocumentFragment();
  for (const line of (text?.trim() || 'Описание в разработке').split(/\r?\n+/)) {
    let paragraph = '';
    const write = () => {
      const p = document.createElement('p');
      const prefix = paragraph.match(/^(Плюсы|Минусы):/u)?.[0];
      if (prefix) {
        const label = document.createElement('strong');
        label.textContent = prefix;
        p.append(label);
      }
      const body = paragraph.slice(prefix?.length ?? 0).trimEnd();
      for (const piece of body.split(/("[^"]+"|«[^»]+»)/gu)) {
        if (/^["«].+["»]$/u.test(piece)) {
          const quote = document.createElement('span');
          quote.className = 'method-quote';
          quote.textContent = '«' + piece.slice(1, -1) + '»';
          p.append(quote);
        } else p.append(piece);
      }
      fragment.append(p);
      paragraph = '';
    };
    for (const { segment } of sentences?.segment(line.trim()) ?? [{ segment: line.trim() }]) {
      if (paragraph.length > 150 && paragraph.length + segment.length > 320) write();
      paragraph += segment;
    }
    if (paragraph) write();
  }
  target.replaceChildren(fragment);
}

export function mountMethods(root, methods, id) {
  root.innerHTML = `<section class="methods" aria-labelledby="methods-heading">
    <div class="page-heading methods-heading">
      <h1 id="methods-heading">Игровые методы и приёмы</h1>
      <div class="method-pager" role="group" aria-label="Перелистывание приёмов">
        <button type="button" aria-label="Предыдущий приём" data-step="-1">${icon('arrow-left')}</button>
        <span></span>
        <button type="button" aria-label="Следующий приём" data-step="1">${icon('arrow-right')}</button>
      </div>
    </div>
    <div class="methods-layout">
      <section class="task-picker" aria-labelledby="task-heading">
        <h2 id="task-heading" class="methods-status">Задачи ведущего</h2>
        <label class="methods-search search-field">${icon('search')}
          <input type="search" aria-label="Поиск по задачам и приёмам" placeholder="Поиск по задачам и приёмам" autocomplete="off">
        </label>
        <div class="task-list" role="group" aria-labelledby="task-heading"></div>
        <select class="task-select" aria-labelledby="task-heading"></select>
      </section>
      <article class="method-reader" aria-labelledby="method-heading">
        <div class="method-art" aria-hidden="true"></div>
        <div class="method-content">
          <h2 id="method-heading"></h2>
          <div class="method-choices" role="group" aria-label="Приёмы для этой задачи"></div>
          <div class="method-body"></div>
        </div>
        <div class="method-tools">
          <a class="method-comment">${icon('message-circle-question')}Задать вопрос или предложить правку</a>
        </div>
      </article>
      <div class="methods-empty" hidden><h2>Ничего не найдено</h2>
        <p>Попробуйте другое слово или вернитесь ко всем задачам.</p>
        <button class="button button-secondary" type="button">Сбросить поиск</button>
      </div>
    </div>
    <div class="methods-status" role="status" aria-atomic="true"></div>
  </section>`;
  const find = selector => root.querySelector(selector);
  const search = find('.methods-search input');
  const layout = find('.methods-layout');
  const empty = find('.methods-empty');
  const status = find('[role=status]');
  const list = find('.task-list');
  const select = find('.task-select');
  const choices = find('.method-choices');
  const body = find('.method-body');
  const reader = find('.method-reader');
  const pager = find('.method-pager');
  const all = groupMethods(methods);
  const visuals = new Map(all.map(({ task, items }) => [task, taskScene(items)]));
  const banner = find('.method-art');
  let currentScene;
  function showScene(scene, animate) {
    if (scene === currentScene) return;
    currentScene = scene;
    banner.hidden = !scene.src;
    banner.replaceChildren();
    if (!scene.src) return;
    const image = new Image();
    image.alt = '';
    image.style.objectPosition = 'center ' + scene.position + '%';
    image.onload = () => {
      if (animate && image.isConnected) image.animate([{ opacity: 0 }, { opacity: 1 }], transition);
    };
    image.onerror = () => { if (banner.contains(image)) banner.hidden = true; };
    image.src = scene.src;
    banner.append(image);
  }
  const lastChoice = new Map();
  let groups, results, active, selected;
  const wrap = (index, length) => (index + length) % length;

  function remember(method) {
    const hash = method ? '#methods/' + encodeURIComponent(methodKey(method)) : '#methods';
    history.replaceState({ ...history.state, methodQuery: search.value }, '', hash);
  }

  function renderTasks() {
    list.replaceChildren();
    select.replaceChildren();
    groups.forEach(({ task, items }, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.task = index;
      button.innerHTML = `${icon(visuals.get(task).symbol)}<span></span>${icon('chevron-right')}`;
      button.querySelector('span').textContent = task;
      if (items.length > 1) {
        const count = document.createElement('small');
        count.textContent = items.length;
        count.setAttribute('aria-label', 'Приёмов: ' + items.length);
        button.lastElementChild.before(count);
      }
      list.append(button);
      select.add(new Option(task, index));
    });
  }

  function show(method, { direction = 0, focus = false, initial = false } = {}) {
    const previous = active;
    const group = groups.find(item => item.items.includes(method));
    const index = groups.indexOf(group);
    const changedTask = group !== previous;
    const oldIndex = groups.indexOf(previous);
    const oldButton = list.children[oldIndex];
    const button = list.children[index];
    const animate = !initial && selected !== method && !reducedMotion();
    const oldHeight = reader.offsetHeight;
    active = group;
    selected = method;
    lastChoice.set(group.task, method);
    if (!initial) remember(method);

    if (changedTask) {
      showScene(visuals.get(group.task), animate);
      select.value = String(index);
      for (const item of list.children) {
        item.setAttribute('aria-pressed', String(item === button));
        item.tabIndex = item === button ? 0 : -1;
      }
      if (animate && oldButton && list.offsetWidth) {
        // Перемещается только подложка. Текст и кнопки остаются на своих местах.
        const delta = oldButton.offsetTop - button.offsetTop;
        const scale = oldButton.offsetHeight / button.offsetHeight;
        button.animate([
          { transform: `translateY(${delta}px) scaleY(${scale})` },
          { transform: 'none' },
        ], { ...transition, pseudoElement: '::before' });
      }
      choices.hidden = group.items.length < 2;
      choices.replaceChildren();
      if (!choices.hidden) {
        for (const item of group.items) {
          const option = document.createElement('button');
          option.type = 'button';
          option.textContent = methodName(item);
          option.addEventListener('click', () => show(item));
          choices.append(option);
        }
      }
    }
    if (focus) button.focus({ preventScroll: true });
    for (const [i, option] of [...choices.children].entries()) {
      option.setAttribute('aria-pressed', String(method === group.items[i]));
    }
    find('#method-heading').textContent = choices.hidden ? methodName(method) : group.task;
    renderText(body, method.text);
    find('.method-comment').href = '#feedback/method/' + encodeURIComponent(methodKey(method));
    const position = results.indexOf(method);
    pager.hidden = false;
    pager.querySelector('span').textContent = `Приём ${position + 1} из ${results.length}`;
    for (const step of pager.querySelectorAll('button')) {
      step.disabled = results.length < 2;
      step.title = methodName(results[wrap(position + Number(step.dataset.step), results.length)]);
    }
    status.textContent = `Приём ${position + 1} из ${results.length}. ${methodName(method)}`;
    if (animate) {
      const target = changedTask ? find('.method-content') : body;
      const shift = (direction || Math.sign(index - oldIndex) || 1) * 12;
      target.getAnimations().forEach(animation => animation.cancel());
      target.animate([{ opacity: 0.25, transform: `translate${changedTask ? 'Y' : 'X'}(${shift}px)` },
        { opacity: 1, transform: 'none' }], transition);
      reader.getAnimations().forEach(animation => animation.cancel());
      const height = reader.offsetHeight;
      if (height !== oldHeight) reader.animate([{ height: oldHeight + 'px' }, { height: height + 'px' }], transition);
    }
  }

  function filter(initial = false) {
    groups = groupMethods(methods, search.value);
    results = groups.flatMap(group => group.items);
    reader.hidden = list.hidden = select.hidden = !results.length;
    pager.hidden = !results.length;
    empty.hidden = !!results.length;
    if (!results.length) {
      status.textContent = 'Подходящих приёмов нет.';
      if (!initial) remember();
      return;
    }
    renderTasks();
    const requested = initial ? results.find(item => methodKey(item) === id) : selected;
    show(results.includes(requested) ? requested : results[0], { initial });
  }

  function chooseTask(index, focus = false, direction = 0) {
    const { task, items } = groups[index];
    const last = lastChoice.get(task);
    show(items.includes(last) ? last : items[0], { focus, direction });
    if (focus) list.children[index].scrollIntoView({ block: 'nearest' });
  }
  function step(direction) {
    const next = wrap(results.indexOf(selected) + direction, results.length);
    show(results[next], { direction, focus: list.contains(document.activeElement) });
  }
  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) chooseTask(Number(button.dataset.task));
  });
  select.addEventListener('change', () => chooseTask(Number(select.value)));
  list.addEventListener('keydown', event => {
    const index = groups.indexOf(active);
    const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (direction) chooseTask(wrap(index + direction, groups.length), true, direction);
    else if (event.key === 'Home') chooseTask(0, true);
    else if (event.key === 'End') chooseTask(groups.length - 1, true);
    else return;
    event.preventDefault();
  });
  find('.methods').addEventListener('keydown', event => {
    if (event.target === search || event.target === select || results.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const fromChoices = choices.contains(event.target);
    step(event.key === 'ArrowRight' ? 1 : -1);
    if (fromChoices) (choices.querySelector('[aria-pressed=true]') || pager.querySelector('button')).focus({ preventScroll: true });
  });
  pager.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) step(Number(button.dataset.step));
  });
  search.addEventListener('input', () => filter());
  find('.methods-empty button').addEventListener('click', () => {
    search.value = '';
    filter();
    search.focus();
  });
  if (!methods.length) {
    pager.hidden = true;
    layout.innerHTML = '<p class="empty">Материалы готовятся.</p>';
    return;
  }
  search.value = history.state?.methodQuery || '';
  filter(true);
}
