import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPlanner } from '../docs/program.js';
import { choiceFilter, rangeFilter, spaceFilter } from '../docs/filter-help.js';

test('Общие фильтры сохраняют введённые значения и множественный выбор', () => {
  const range = rangeFilter('age', 'ageMin', 'ageMax', { ageMin: 7 });
  assert.match(range, /name="ageMin"[^>]+value="7"/);
  assert.match(range, /name="ageMax"[^>]+value=""/);
  assert.equal(choiceFilter('activity', [1, 3]).match(/checked/g)?.length, 2);
  assert.equal(choiceFilter('contact').match(/type="checkbox"/g)?.length, 5);
  assert.match(spaceFilter('medium'), /value="medium" selected>Средняя \(2–5 м² на человека\)/);
});

test('Готовая программа сохраняет порядок, пустой подбор не предлагает выгрузку', () => {
  const games = [{ id: 'a', name: 'Один' }, { id: 'b', name: 'Два' }];
  const ready = renderPlanner({ games, programs: [{ id: 'p', name: 'Тест', gameIds: ['b', 'a'] }] });
  assert.match(ready, /#game\/b[^]*#game\/a/);
  assert.doesNotMatch(ready, /data-planner-slot|Варианты замены/);
  assert.match(ready, /data-planner-download/);
  const empty = renderPlanner({ games, programs: [] });
  assert.doesNotMatch(empty, /data-planner-download/);
  assert.match(empty, /Выберите хотя бы одно условие/);
});
