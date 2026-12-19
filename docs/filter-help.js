export const filterTitles = {
  age: 'Возраст участников, лет',
  players: 'Количество участников',
  activity: 'Физическая активность',
  contact: 'Тактильность',
  vocal: 'Вокальные возможности',
  space: 'Размер игровой площадки',
};

export const spaceNames = { small: 'Малая', medium: 'Средняя', large: 'Большая' };
export const vocalNames = { none: 'Без вокала', low: 'Немного вокала', high: 'Выраженный вокал' };
const spaceDetails = {
  small: 'Менее 2 м² на человека',
  medium: '2–5 м² на человека',
  large: 'Более 5 м² на человека',
};

const help = {
  age: ['Укажите возраст самого младшего и самого старшего участника. Если возраст у всех один, достаточно заполнить одно поле.'],
  players: ['Укажите минимальный и максимальный возможный размер группы. Игра должна подходить на всём указанном диапазоне. Если число участников известно точно, достаточно заполнить одно поле.'],
  activity: [
    '1 — игра на месте или с небольшими перемещениями',
    '2 — участники двигаются недолго и медленно',
    '3 — участники много двигаются в спокойном темпе, возможен короткий бег',
    '4 — участники большую часть игры быстро идут или бегут',
    '5 — интенсивное движение на протяжении всей игры, в том числе бег',
    'Можно отметить несколько уровней.',
  ],
  contact: [
    '1 — касаний почти нет',
    '2 — иногда возникают лёгкие касания',
    '3 — контакт длительный и умеренный',
    '4 — контакт длительный, возможны отдельные резкие касания',
    '5 — интенсивный контакт большую часть игры',
    'Можно отметить несколько уровней.',
  ],
  vocal: [
    'Без вокала — речь нужна главным образом для объяснения игры',
    'Немного вокала — ведущий поёт отдельные фразы, вся группа петь не обязана',
    'Выраженный вокал — в основе игры песня или речитатив, голос и дикция важны',
    'Можно выбрать несколько вариантов.',
  ],
  space: ['Разделите полезную площадь на число участников. Небольшая площадка — менее 2 м² на человека, средняя — от 2 до 5 м², большая — более 5 м². Подбор учитывает выбранную площадку и игры, для которых достаточно меньшей.'],
};

function filterLegend(name) {
  return `<legend>${filterTitles[name]} <button class="info-trigger" type="button" aria-label="Подсказка: ${filterTitles[name]}" aria-expanded="false" aria-controls="site-help" data-help="${name}"><span aria-hidden="true">i</span></button></legend>`;
}

export function rangeFilter(name, min, max, values = {}) {
  const field = (key, label) => {
    const value = Number.isFinite(values[key]) ? values[key] : '';
    return `<label>${label}<input aria-label="${filterTitles[name]}, ${label.toLowerCase()}" inputmode="numeric" type="number" name="${key}" min="1" step="1" value="${value}"></label>`;
  };
  return `<fieldset class="filter-range">${filterLegend(name)}<div>${field(min, 'От')}${field(max, 'До')}</div></fieldset>`;
}

export function choiceFilter(name, selected = []) {
  const isVocal = name === 'vocal';
  const options = isVocal ? Object.entries(vocalNames) : [1, 2, 3, 4, 5].map(level => [level, level]);
  return `<fieldset class="${isVocal ? 'filter-vocals' : 'filter-scale'}">
    ${filterLegend(name)}<div>${options.map(([value, label]) =>
      `<label><input type="checkbox" name="${name}" value="${value}" ${selected.includes(value) ? 'checked' : ''}><span>${label}</span></label>`
    ).join('')}</div></fieldset>`;
}

export function spaceFilter(selected) {
  return `<fieldset class="filter-range">${filterLegend('space')}
    <select name="space" aria-label="${filterTitles.space}">
      <option value="">Не выбрано</option>
      ${Object.entries(spaceNames).map(([key, label]) =>
        `<option value="${key}" ${selected === key ? 'selected' : ''}>${label} (${spaceDetails[key].toLocaleLowerCase('ru')})</option>`
      ).join('')}
    </select></fieldset>`;
}

export function bindHelpPopovers() {
  const popup = document.createElement('div');
  popup.id = 'site-help';
  popup.className = 'help-popover';
  const supportsPopover = typeof popup.showPopover === 'function';
  if (supportsPopover) popup.setAttribute('popover', 'manual');
  else popup.hidden = true;
  popup.setAttribute('role', 'status');
  document.body.append(popup);
  let trigger;
  let openedByHover = false;
  let hoverTimer;

  function close() {
    clearTimeout(hoverTimer);
    if (!trigger) return;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-describedby');
    trigger = undefined;
    if (supportsPopover) popup.hidePopover();
    else popup.hidden = true;
  }

  function position() {
    if (!trigger) return;
    if (!trigger.isConnected) { close(); return; }
    const target = trigger.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = popup;
    const viewport = document.documentElement;
    if (target.bottom <= document.querySelector('#site-header').offsetHeight || target.top >= viewport.clientHeight) { close(); return; }
    const right = target.right + 8;
    const below = target.bottom + 8;
    const onRight = right + width <= viewport.clientWidth - 8;
    const left = onRight ? right : Math.max(8, Math.min(target.left, viewport.clientWidth - width - 8));
    const top = onRight ? Math.max(8, Math.min(target.top, viewport.clientHeight - height - 8))
      : below + height <= viewport.clientHeight - 8 ? below : Math.max(8, target.top - height - 8);
    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
  }

  function open(button, hover) {
    close();
    const key = button.dataset.help;
    const lines = help[key] ?? [spaceDetails[key]];
    popup.replaceChildren(...lines.map(line => {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      return paragraph;
    }));
    trigger = button;
    openedByHover = hover;
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-describedby', popup.id);
    if (supportsPopover) popup.showPopover();
    else popup.hidden = false;
    position();
  }

  document.addEventListener('click', event => {
    if (popup.contains(event.target)) return;
    const button = event.target.closest('[data-help]');
    if (!button) { close(); return; }
    if (button !== trigger) open(button, false);
    else if (openedByHover) { clearTimeout(hoverTimer); openedByHover = false; }
    else close();
  });
  document.addEventListener('pointerover', event => {
    const button = event.target.closest('[data-help-hover]');
    if (button === trigger || popup.contains(event.target)) clearTimeout(hoverTimer);
    if (event.pointerType === 'mouse' && button && button !== trigger) open(button, true);
  });
  document.addEventListener('pointerout', event => {
    if (!openedByHover || !trigger || event.pointerType !== 'mouse') return;
    if ((trigger.contains(event.target) || popup.contains(event.target)) &&
        !trigger.contains(event.relatedTarget) && !popup.contains(event.relatedTarget)) {
      hoverTimer = setTimeout(close, 160);
    }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && trigger) close(); });
  document.addEventListener('focusin', event => {
    if (trigger && !trigger.contains(event.target) && !popup.contains(event.target)) close();
  });
  document.addEventListener('scroll', position, { capture: true, passive: true });
  window.addEventListener('resize', position);
  window.addEventListener('hashchange', close);
  new MutationObserver(() => { if (trigger && !trigger.isConnected) close(); }).observe(document.querySelector('main'), { childList: true, subtree: true });
}
