import { downloadProgram } from './export-program.js';
import { choiceFilter, rangeFilter, spaceFilter, spaceNames, vocalNames } from './filter-help.js';
import { icon, reducedMotion, transition, reveal } from './ui.js';

const states = new WeakMap();
const spaces = Object.entries(spaceNames);
const vocals = Object.entries(vocalNames);
const emptyFilters = () => ({
  ageMin: null, ageMax: null, playersMin: null, playersMax: null,
  activity: [], contact: [], vocal: [], space: '',
});
const russian = new Intl.Collator('ru');
const plurals = new Intl.PluralRules('ru');
const years = { one: 'год', few: 'года', many: 'лет' };
const players = { one: 'участник', few: 'участника', many: 'участников' };

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function gameLink(game) {
  return `<a class="planner-game-link" href="#game/${html(encodeURIComponent(game.id))}">${html(game.name)}</a>`;
}

function isIntro(game) {
  return game?.id === 'imena' || /^имена$/iu.test(String(game?.name ?? '').trim());
}

function programGames(content, program) {
  const games = new Map(content.games.map(game => [game.id, game]));
  return [...new Set(program?.gameIds ?? [])].map(id => games.get(id)).filter(Boolean);
}

function ageRange(label = '') {
  const ages = String(label ?? '').match(/\d+/g)?.map(Number) ?? [];
  return [ages[0], ages[1] ?? ages[0]];
}

function durationLabel(filters) {
  // Одно заполненное поле означает точный возраст, как и при подборе игр.
  const ageMin = filters.ageMin ?? filters.ageMax;
  if (ageMin == null) return 'Укажите возраст участников, чтобы узнать продолжительность программы.';
  if (ageMin < 3) return 'Для групп с участниками младше 3 лет нет рекомендации по продолжительности.';
  const limit = [[6, 30], [9, 35], [12, 40], [15, 50], [Infinity, 60]].find(([max]) => ageMin <= max);
  return `Рекомендуемая продолжительность — ${limit[1]} минут`;
}

function rangeLabel(min, max, forms) {
  if (min == null && max == null) return '';
  const value = min != null && max != null && min !== max ? `${min}–${max}` : min ?? max;
  return `${value} ${forms[plurals.select(max ?? min)] ?? forms.many}`;
}

function filterLabels(filters) {
  const space = spaces.find(([key]) => key === filters.space);
  return [
    rangeLabel(filters.ageMin, filters.ageMax, years),
    rangeLabel(filters.playersMin, filters.playersMax, players),
    filters.activity.length && `Активность ${filters.activity.join(', ')} из 5`,
    filters.contact.length && `Тактильность ${filters.contact.join(', ')} из 5`,
    ...vocals.filter(([key]) => filters.vocal.includes(key)).map(([, label]) => label),
    space && `${space[1]} площадка`,
  ].filter(Boolean);
}

function assess(game, filters) {
  const reasons = [];
  const youngest = filters.ageMin ?? filters.ageMax;
  const oldest = filters.ageMax ?? filters.ageMin;
  if (youngest != null) {
    if (game.age == null) reasons.push({ text: 'Возраст не указан', cost: 1 });
    else if (game.age > youngest) {
      reasons.push({ text: `Минимальный возраст — ${rangeLabel(game.age, null, years)}`, cost: game.age - youngest === 1 ? 2 : 5 });
    }
    if (game.maxAge != null && game.maxAge < oldest) {
      reasons.push({ text: `Максимальный возраст — ${rangeLabel(game.maxAge, null, years)}`, cost: oldest - game.maxAge === 1 ? 2 : 5 });
    }
  }

  const smallest = filters.playersMin ?? filters.playersMax;
  const largest = filters.playersMax ?? filters.playersMin;
  if (smallest != null) {
    const smallGap = game.minPlayers == null ? 0 : game.minPlayers - smallest;
    const largeGap = game.maxPlayers == null ? 0 : largest - game.maxPlayers;
    if (smallGap > 0) reasons.push({
      text: `Минимум участников — ${game.minPlayers}`,
      cost: smallGap <= Math.max(2, Math.floor(smallest / 5)) ? 2 : 5,
    });
    if (largeGap > 0) reasons.push({
      text: `Максимум участников — ${game.maxPlayers}`,
      cost: largeGap <= Math.max(2, Math.floor(largest / 5)) ? 2 : 5,
    });
    if (smallGap <= 0 && largeGap <= 0 && (game.minPlayers == null || game.maxPlayers == null)) {
      reasons.push({ text: 'Размер группы указан частично', cost: 1 });
    }
  }

  for (const [key, label] of [['activity', 'Физическая активность'], ['contact', 'Тактильность']]) {
    const levels = filters[key];
    if (!levels.length || levels.includes(game[key])) continue;
    if (game[key] == null) reasons.push({ text: `${label} не указана`, cost: 1 });
    else reasons.push({
      text: `${label} ${game[key]} из 5`,
      cost: levels.some(level => Math.abs(level - game[key]) === 1) ? 2 : 5,
    });
  }

  if (filters.vocal.length && !filters.vocal.includes(game.vocal)) {
    const vocal = vocals.findIndex(([key]) => key === game.vocal);
    if (vocal < 0) reasons.push({ text: 'Вокал не указан', cost: 1 });
    else reasons.push({
      text: vocals[vocal][1],
      cost: vocals.some(([key], index) => filters.vocal.includes(key) && Math.abs(vocal - index) === 1) ? 2 : 5,
    });
  }

  if (filters.space) {
    const needed = spaces.findIndex(([key]) => key === game.space);
    const available = spaces.findIndex(([key]) => key === filters.space);
    if (needed < 0) reasons.push({ text: 'Размер площадки не указан', cost: 1 });
    else if (needed > available) reasons.push({
      text: `Нужна ${spaces[needed][1].toLowerCase()} площадка`,
      cost: needed - available === 1 ? 2 : 5,
    });
  }

  const cost = reasons.reduce((sum, reason) => sum + reason.cost, 0);
  return { reasons, cost, rank: cost === 0 ? 'fit' : cost <= 4 ? 'near' : 'mismatch' };
}

function differences(game, target) {
  return ['activity', 'contact'].reduce((total, key) => {
    if (target[key] == null) return total;
    return total + (game[key] == null ? 3 : Math.abs(game[key] - target[key]));
  }, 0);
}

function ranked(games, target, assessed) {
  return games
    .map(game => ({ game, ...assessed.get(game.id), distance: differences(game, target) }))
    .sort((first, second) => first.cost - second.cost || first.distance - second.distance ||
      russian.compare(first.game.name, second.game.name));
}

function closestProgram(programs, filters) {
  const youngest = filters.ageMin ?? filters.ageMax;
  const oldest = filters.ageMax ?? filters.ageMin;
  if (youngest == null) return programs[0];
  const distance = program => {
    const [min, max] = ageRange(program.ageLabel);
    if (min == null) return Infinity;
    return Math.max(min - youngest, 0) + Math.max(oldest - max, 0);
  };
  return programs.reduce((best, program) => distance(program) < distance(best) ? program : best, programs[0]);
}

function buildPlan(content, filters) {
  if (!filterLabels(filters).length) return [];

  const matching = content.games.filter(game => assess(game, filters).rank === 'fit');
  const base = programGames(content, closestProgram(content.programs, filters));
  const targets = base.length ? base : [
    { name: 'Имена', activity: 1, contact: 1 }, { activity: 2, contact: 1 }, { activity: 3, contact: 2 },
    { activity: 4, contact: 3 }, { activity: 4, contact: 5 }, { activity: 3, contact: 3 },
    { activity: 1, contact: 2 },
  ];
  const matchingIds = new Set(matching.map(game => game.id));
  const reserved = new Set(base.filter(game => matchingIds.has(game.id)).map(game => game.id));
  return targets.flatMap(target => {
    if (reserved.has(target.id)) return [{ gameId: target.id, target }];
    const available = matching.filter(game => !reserved.has(game.id) && isIntro(target) === isIntro(game));
    const best = available.sort((first, second) => differences(first, target) - differences(second, target) ||
      russian.compare(first.name, second.name))[0];
    if (!best) return [];
    reserved.add(best.id);
    return [{ gameId: best.id, target }];
  });
}

function alternatives(content, lineup, assessed, slot) {
  if (isIntro(slot.target)) return [];
  const selected = new Set(lineup.map(entry => entry.gameId));
  const usable = content.games.filter(game => !selected.has(game.id) && !isIntro(game) && assessed.get(game.id).rank !== 'mismatch');
  const choices = ranked(usable, slot.target, assessed);
  // После замены исходная игра может оказаться за пределами первых пяти предложений.
  const previous = choices.findIndex(choice => choice.game.id === slot.previousId);
  if (previous > 0) choices.unshift(...choices.splice(previous, 1));
  const near = choices.filter(choice => choice.rank === 'near');
  const exact = choices.filter(choice => choice.rank === 'fit').slice(0, 5 - Math.min(near.length, 2));
  return [...exact, ...near.slice(0, 5 - exact.length)];
}

function getState(content) {
  if (!states.has(content)) {
    states.set(content, {
      mode: content.programs.length ? 'ready' : 'custom',
      programId: content.programs[0]?.id,
      filters: emptyFilters(),
      draftFilters: emptyFilters(),
      customLineup: [],
    });
  }
  return states.get(content);
}

function currentProgram(content, state) {
  return content.programs.find(program => program.id === state.programId);
}

function programSummary(content, state) {
  const program = currentProgram(content, state);
  if (state.mode === 'ready') return {
    title: program?.name ?? 'Готовые программы',
    summary: [program?.ageLabel, program?.description].filter(Boolean),
    games: programGames(content, program),
  };
  const byId = new Map(content.games.map(game => [game.id, game]));
  const games = state.customLineup.map(slot => byId.get(slot.gameId)).filter(Boolean);
  return {
    title: 'Ваша игровая программа',
    summary: [...filterLabels(state.filters), durationLabel(state.filters)],
    games,
    cautions: games.map(game => assess(game, state.filters).reasons.map(reason => reason.text).join(' · ')),
  };
}

function draftNotice(state) {
  if (!filterLabels(state.filters).length || !filtersChanged(state)) return '';
  return 'Условия изменены. Нажмите «Подобрать игры», чтобы обновить программу.';
}

function filtersChanged(state) {
  return JSON.stringify(state.filters) !== JSON.stringify(state.draftFilters);
}

function alternativeTags(choice) {
  if (choice.rank === 'fit') return '<div class="planner-tags"><span class="planner-tag">Подходит</span></div>';
  return `<div class="planner-tags">${choice.reasons.map(reason =>
    `<span class="planner-tag planner-tag-near">${html(reason.text)}</span>`).join('')}</div>`;
}

function renderResults(content, state) {
  const program = currentProgram(content, state);
  const isCustom = state.mode === 'custom';
  const { title, summary, games, cautions } = programSummary(content, state);
  const lineup = isCustom ? state.customLineup : [];
  const summaryLabels = isCustom ? summary.slice(0, -1) : [];
  const assessed = isCustom ? new Map(content.games.map(game => [game.id, assess(game, state.filters)])) : null;

  return `<div class="planner-summary">
    <div class="planner-summary-heading">
      <h2 tabindex="-1" aria-describedby="planner-result-info">${html(title)}</h2>
      ${games.length ? `<button type="button" class="button button-secondary planner-download" data-planner-download>${icon('download')}Скачать Excel</button>` : ''}
    </div>
    ${isCustom ? `<p class="planner-duration" ${summaryLabels.length ? '' : 'id="planner-result-info"'}>${summaryLabels.length ? html(summary.at(-1)) : 'Выберите хотя бы одно условие и нажмите «Подобрать игры».'}</p>
      ${summaryLabels.length ? `<ul class="planner-summary-filters" aria-label="Выбранные условия">${summaryLabels.map(label =>
        `<li>${html(label)}</li>`).join('')}</ul>` : ''}` :
      (program?.description ? `<p>${html(program.description)}</p>` : '')}
    <div class="planner-meta">
      ${!isCustom && program?.ageLabel ? `<p class="planner-ready-age">${icon('users-round')}${html(program.ageLabel)}</p>` : ''}
      ${games.length ? `<p class="planner-count" id="planner-result-info">Игр в программе: ${games.length}</p>` : ''}
    </div>
    ${isCustom ? `<p class="planner-export-status" role="status" data-planner-draft>${draftNotice(state)}</p>` : ''}
    <p class="planner-export-status" role="status" data-planner-export-status></p>
  </div>
  ${games.length ? `<ol class="planner-list">${games.map((game, index) => {
    const choices = isCustom ? alternatives(content, lineup, assessed, lineup[index]) : [];
    return `<li class="planner-item">
      <span class="planner-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      <div class="planner-game">
        ${gameLink(game)}
        ${game.summary ? `<p>${html(game.summary)}</p>` : ''}
        ${cautions?.[index] ? `<p class="planner-caution">${html(cautions[index])}</p>` : ''}
        ${choices.length ? `<details class="planner-alternatives" data-slot="${index}" ${lineup[index].open ? 'open' : ''}>
          <summary aria-label="Варианты замены для игры «${html(game.name)}» — ${choices.length}">${icon('chevron-right')}Варианты замены · ${choices.length}</summary>
          <ul>${choices.map(choice => `<li class="planner-alternative">
            <div>${gameLink(choice.game)}${alternativeTags(choice)}</div>
            <button type="button" class="button button-secondary" data-planner-slot="${index}" data-planner-game="${html(choice.game.id)}" aria-label="Заменить «${html(game.name)}» на «${html(choice.game.name)}»">Заменить</button>
          </li>`).join('')}</ul>
        </details>` : ''}
      </div>
    </li>`;
  }).join('')}</ol>` :
    isCustom && summaryLabels.length ?
      '<p id="planner-result-info" class="planner-empty planner-no-results">Подходящих игр нет. Снимите часть ограничений и повторите подбор.</p>' :
      isCustom ? '' : '<p id="planner-result-info" class="planner-empty planner-no-results">В этой программе пока нет игр.</p>'}`;
}

function renderControls(content, state) {
  if (state.mode === 'ready') {
    return `<h2 id="planner-prompt">Выберите программу</h2>
      ${content.programs.length ? `
        <select class="planner-ready-select" aria-labelledby="planner-prompt">
          ${content.programs.map(program => `<option value="${html(program.id)}" ${program.id === state.programId ? 'selected' : ''}>${html([program.ageLabel, program.name].filter(Boolean).join(' · '))}</option>`).join('')}
        </select>
        <div class="planner-ready-list">${content.programs.map(program =>
          `<button type="button" class="planner-ready-choice" data-planner-program="${html(program.id)}" aria-pressed="${program.id === state.programId}">
            <span><strong>${html(program.ageLabel || program.name)}</strong>
              ${program.ageLabel ? `<span>${html(program.name)}</span>` : ''}</span>
            ${icon('chevron-right')}
          </button>`).join('')}
        </div>` : '<p class="planner-empty">Готовых программ пока нет.</p>'}`;
  }

  const filters = state.draftFilters;
  return `<form class="planner-form">
    <h2>Условия проведения</h2>
    ${rangeFilter('age', 'ageMin', 'ageMax', filters)}
    ${rangeFilter('players', 'playersMin', 'playersMax', filters)}
    ${choiceFilter('activity', filters.activity)}
    ${choiceFilter('contact', filters.contact)}
    ${choiceFilter('vocal', filters.vocal)}
    ${spaceFilter(filters.space)}
    <div class="planner-actions">
      <button type="submit" class="button button-primary">Подобрать игры</button>
      <button type="button" class="button button-secondary" data-planner-reset>Сбросить фильтры</button>
    </div>
  </form>`;
}

export function renderPlanner(content) {
  const state = getState(content);
  return `<section class="planner">
    <div class="planner-heading">
      <h1>Игровые программы</h1>
      <p>Выберите готовую программу или подберите игры для своей группы.</p>
      <nav class="planner-modes" aria-label="Режим игровой программы">
        <button type="button" class="planner-mode" data-planner-mode="ready" aria-pressed="${state.mode === 'ready'}">Готовые программы</button>
        <button type="button" class="planner-mode" data-planner-mode="custom" aria-pressed="${state.mode === 'custom'}">Собрать свою</button>
      </nav>
    </div>
    <div class="planner-layout">
      <aside class="planner-filters">${renderControls(content, state)}</aside>
      <div class="planner-body">${renderResults(content, state)}</div>
    </div>
  </section>`;
}

export function bindPlanner(root, content) {
  const planner = root.matches('.planner') ? root : root.querySelector('.planner');
  if (!planner) return;
  const state = getState(content);
  const controls = planner.querySelector('.planner-filters');
  const results = planner.querySelector('.planner-body');

  function refreshWorkspace() {
    controls.innerHTML = renderControls(content, state);
    results.innerHTML = renderResults(content, state);
    reveal(controls);
    reveal(results);
  }

  function chooseProgram(id) {
    if (id === state.programId) return;
    const list = controls.querySelector('.planner-ready-list');
    const previous = list.querySelector('[aria-pressed=true]');
    const button = [...list.children].find(item => item.dataset.plannerProgram === id);
    if (!button) return;
    state.programId = id;
    controls.querySelector('.planner-ready-select').value = id;
    previous?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    results.innerHTML = renderResults(content, state);
    if (reducedMotion()) return;
    const delta = previous ? previous.offsetTop - button.offsetTop : 0;
    if (delta) {
      const scale = previous.offsetHeight / button.offsetHeight;
      button.animate([
        { transform: `translateY(${delta}px) scaleY(${scale})` },
        { transform: 'none' },
      ], { ...transition, pseudoElement: '::before' });
    }
    reveal(results, delta > 0 ? -12 : 12);
  }

  function readFilters(form) {
    const data = new FormData(form);
    const number = name => data.get(name) ? Number(data.get(name)) : null;
    return {
      ageMin: number('ageMin'),
      ageMax: number('ageMax'),
      playersMin: number('playersMin'),
      playersMax: number('playersMax'),
      activity: data.getAll('activity').map(Number),
      contact: data.getAll('contact').map(Number),
      vocal: data.getAll('vocal'),
      space: data.get('space'),
    };
  }

  planner.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const button = event.target.closest('.planner-mode, .planner-ready-choice');
    if (!button) return;
    const horizontal = button.matches('.planner-mode');
    const buttons = [...button.parentElement.children];
    const index = buttons.indexOf(button);
    let target;
    if (event.key === 'Home') target = buttons[0];
    else if (event.key === 'End') target = buttons.at(-1);
    else if (event.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) target = buttons[(index + 1) % buttons.length];
    else if (event.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) target = buttons.at(index - 1);
    else return;
    event.preventDefault();
    target.focus();
    target.click();
  });

  controls.addEventListener('change', event => {
    if (event.target.matches('.planner-ready-select')) chooseProgram(event.target.value);
  });

  results.addEventListener('toggle', event => {
    if (!event.target.matches('.planner-alternatives')) return;
    const slot = state.customLineup[event.target.dataset.slot];
    if (slot) slot.open = event.target.open;
  }, true);

  controls.addEventListener('input', event => {
    const form = event.target.form;
    if (!form?.matches('.planner-form')) return;
    state.draftFilters = readFilters(form);
    const notice = results.querySelector('[data-planner-draft]');
    const message = draftNotice(state);
    if (notice.textContent !== message) notice.textContent = message;
    if (!event.target.matches('input[type="number"]')) return;
    form.elements.namedItem('ageMax').setCustomValidity('');
    form.elements.namedItem('playersMax').setCustomValidity('');
  });

  controls.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('.planner-form')) return;
    event.preventDefault();
    const filters = readFilters(form);
    state.draftFilters = filters;
    for (const key of ['age', 'players']) {
      const maxField = form.elements.namedItem(`${key}Max`);
      const min = filters[`${key}Min`];
      const max = filters[`${key}Max`];
      if (min != null && max != null && max < min) {
        maxField.setCustomValidity('Верхняя граница должна быть не меньше нижней.');
        form.reportValidity();
        return;
      }
    }
    if (filtersChanged(state)) {
      state.filters = filters;
      state.customLineup = buildPlan(content, filters);
      results.innerHTML = renderResults(content, state);
      reveal(results);
    }
    const summary = results.querySelector('.planner-summary');
    summary.querySelector('h2').focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start' });
  });

  planner.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { plannerMode, plannerProgram, plannerGame, plannerSlot } = button.dataset;
    if (plannerMode && plannerMode !== state.mode) {
      state.mode = plannerMode;
      for (const mode of planner.querySelectorAll('.planner-mode')) mode.setAttribute('aria-pressed', String(mode === button));
      refreshWorkspace();
    }
    if (plannerProgram) chooseProgram(plannerProgram);
    if (button.hasAttribute('data-planner-reset')) {
      state.filters = emptyFilters();
      state.draftFilters = emptyFilters();
      state.customLineup = [];
      refreshWorkspace();
      controls.querySelector('[name="ageMin"]').focus();
    }
    if (button.hasAttribute('data-planner-download')) {
      const status = results.querySelector('[data-planner-export-status]');
      button.disabled = true;
      status.textContent = '';
      try {
        const program = programSummary(content, state);
        if (state.mode === 'custom') {
          program.summary = [filterLabels(state.filters).join(' · ')];
          if (state.filters.ageMin != null || state.filters.ageMax != null) {
            program.summary.push(durationLabel(state.filters));
          }
        }
        await downloadProgram(program);
      } catch (error) {
        console.error(error);
        status.textContent = 'Не удалось скачать Excel. Попробуйте ещё раз.';
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (plannerGame && state.mode === 'custom') {
      const lineup = state.customLineup;
      const index = Number(plannerSlot);
      if (!lineup[index] || isIntro(lineup[index].target) || lineup.some(slot => slot.gameId === plannerGame)) return;
      lineup[index].previousId = lineup[index].gameId;
      lineup[index].gameId = plannerGame;
      lineup[index].open = false;
      results.innerHTML = renderResults(content, state);
      const item = results.querySelectorAll('.planner-item')[index];
      item.querySelector('.planner-game-link').focus();
      reveal(item);
    }
  });
}
