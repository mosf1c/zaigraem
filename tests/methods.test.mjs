import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { groupMethods, taskScene } from '../docs/methods.js';

const task = 'Выбрать водящего';
const rhyme = { task, methodName: 'Весёлая считалка', text: 'Все встают в круг.' };
const greeting = { title: 'Начать игру', text: 'Ведущий поёт   закличку.' };
const choice = { task, title: 'Кто хочет?', text: 'Спросите участников.' };
const methods = [rhyme, greeting, choice];
const both = { task, items: [rhyme, choice] };
const intro = { task: greeting.title, items: [greeting] };

test('Группы и приёмы сохраняют порядок появления и исходные объекты', () => {
  const grouped = groupMethods(methods);
  assert.deepEqual(grouped, [both, intro]);
  assert.equal(grouped[0].items[1], choice);
  assert.deepEqual(groupMethods(methods, '   '), grouped);
});

test('Совпадение по части задачи возвращает все её приёмы', () => {
  assert.deepEqual(groupMethods(methods, '  БРАТЬ   водя  '), [both]);
  assert.deepEqual(groupMethods(methods, 'начать'), [intro]);
});

test('Совпадение по названию или описанию оставляет только найденные приёмы', () => {
  assert.deepEqual(groupMethods(methods, 'веселая'), [{ task, items: [rhyme] }]);
  assert.deepEqual(groupMethods(methods, 'кто хочет'), [{ task, items: [choice] }]);
  assert.deepEqual(groupMethods(methods, 'Поет закличку'), [intro]);
});

test('Пустой список или запрос без совпадений дают пустой результат', () => {
  assert.deepEqual(groupMethods([]), []);
  assert.deepEqual(groupMethods(methods, 'бубен'), []);
});

test('У десяти исходных задач разные сцены, поиск и смена приёма сохраняют сюжет', () => {
  const { methods } = JSON.parse(readFileSync(new URL('../docs/content.json', import.meta.url), 'utf8'));
  const all = groupMethods(methods);
  const frames = new Set();
  for (const { items } of all) {
    const scene = taskScene(items);
    assert.ok(scene.src && existsSync(new URL('../docs/' + scene.src, import.meta.url)));
    frames.add(scene.src + ':' + scene.position);
    for (const item of items) assert.equal(taskScene([item]), scene);
  }
  assert.equal(frames.size, 10);
  assert.equal(taskScene(groupMethods(methods, 'Считалка').find(g => g.items.some(i => i.id === 'counting-rhyme')).items),
    taskScene([{ id: 'ask-for-volunteers' }]));
  assert.equal(taskScene([{ id: 'new' }]).src, undefined);
});
