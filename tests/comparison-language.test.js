'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { loadApplication } = require('./helpers/app-harness.js');

const fields = {
  amount: '#comparison-financed-value', term: '#comparison-term',
  correction: '#comparison-correction-rate', system: '#comparison-system', credit: '#comparison-credit-type',
};

async function navigate(app, language, options = {}) {
  app.element('#language-select').value = language;
  await app.element('#language-select').dispatch('change');
  const destination = app.context.location.href;
  assert.ok(new URL(destination).pathname.includes(language === 'en' ? '/en/compare/' : language === 'es' ? '/es/comparar/' : '/comparar/'));
  assert.equal(new URL(destination).search, '', 'financial draft is not added to the URL');
  return loadApplication({ page: 'comparison', language, storage: app.storage,
    sessionStorage: app.sessionStorage, ...options });
}

for (const from of ['pt-BR', 'en', 'es']) {
  for (const to of ['pt-BR', 'en', 'es'].filter((language) => language !== from)) {
    test(`${from} -> ${to}: real navigation preserves comparison inputs and financial results`, async () => {
      const app = await loadApplication({ page: 'comparison', language: from, basePath: '/repo' });
      app.element(fields.amount).value = from === 'en' ? '50,000.01' : '50.000,01';
      app.element(fields.term).value = '60';
      app.element(fields.correction).value = from === 'en' ? '0.125123456789' : '0,125123456789';
      app.element(fields.system).value = 'price';
      app.element(fields.credit).value = 'vehicle';
      await app.element('#comparison-form').dispatch('change');
      await app.settle();
      const before = JSON.parse(JSON.stringify(app.calculations));
      const next = await navigate(app, to, { basePath: '/repo' });
      assert.ok(app.context.location.pathname.startsWith('/repo/'), 'keeps the repository subpath');
      for (const key of ['term', 'system', 'credit']) assert.equal(next.element(fields[key]).value, app.element(fields[key]).value);
      assert.equal(next.context.FinancingI18n.parseLocalizedNumber(next.element(fields.amount).value), 50000.01);
      assert.equal(next.context.FinancingI18n.parseRatePercent(next.element(fields.correction).value), 0.125123456789);
      const expected = before.slice(-next.calculations.length);
      assert.deepEqual(JSON.parse(JSON.stringify(next.calculations)), expected, 'same complete financial schedules');
      assert.equal(next.sessionStorage.size, 0, 'consumes the transient draft once');
    });
  }
}

test('language switch carries an uncalculated, invalid draft without replacing it with defaults', async () => {
  const app = await loadApplication({ page: 'comparison', language: 'pt-BR' });
  app.element(fields.amount).value = '';
  app.element(fields.term).value = '0';
  app.element(fields.correction).value = '0,1,2';
  app.element(fields.system).value = 'price';
  app.element(fields.credit).value = 'vehicle';
  // Navigate before the delayed form recalculation, just as a quick user edit.
  const next = await navigate(app, 'en');
  assert.equal(next.element(fields.amount).value, '');
  assert.equal(next.element(fields.term).value, '0');
  assert.equal(next.element(fields.correction).value, '0,1,2');
  assert.equal(next.element(fields.system).value, 'price');
  assert.equal(next.element(fields.credit).value, 'vehicle');
  assert.equal(next.calculations.length, 0);
  assert.equal(next.element('#comparison-table').classList.contains('d-none'), true);
});

test('corrupt session data or blocked storage keeps comparison startup and navigation usable', async () => {
  const session = new Map([['mapa-das-parcelas-comparison-language-v1', '{broken']]);
  const corrupt = await loadApplication({ page: 'comparison', sessionStorage: session });
  assert.ok(corrupt.calculations.length);
  const blocked = await loadApplication({ page: 'comparison', sessionStorageBlocked: true });
  await navigate(blocked, 'es', { sessionStorageBlocked: true });
  assert.ok(blocked.calculations.length);
});
