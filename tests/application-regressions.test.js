'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const finance = require('../assets/js/finance.js');
const simulationState = require('../assets/js/simulation-state.js');
const { loadApplication } = require('./helpers/app-harness.js');

const bcb = JSON.parse(readFileSync(join(__dirname, '../assets/data/bcb-credit-rates.json'), 'utf8'));
bcb.defaultInterestRate.annualEquivalentRatePercent = 12.095;
const scenario = {
  amountCents: 30000000, term: 360, ratePercent: 14.979655,
  ratePeriod: 'annual', annualRateType: 'effective', monthlyExtraCostCents: 0,
  firstDueDate: null, correction: { mode: 'none', monthlyRatePercent: 0, monthlyRatesPercent: [] },
  system: 'price', extraPayments: [],
};

for (const language of ['pt-BR', 'en', 'es']) {
  test(`${language}: first visit reads the three-decimal BCB default as a rate`, async () => {
    const app = await loadApplication({ language, bcbData: bcb });
    const calculation = app.calculations.at(-1);
    assert.ok(calculation, 'actual app startup calculates a simulation');
    assert.equal(calculation.config.ratePercent, 12.095);
    assert.equal(calculation.config.financedCents, 40000000);
    assert.ok(calculation.result.current.stats.initialTotalPaymentCents < 1000000);
    assert.ok(app.element('#summary-grid').innerHTML.includes(app.context.FinancingI18n.formatCurrency(
      calculation.result.current.stats.totalPaidCents,
    )));
  });

  test(`${language}: URL scenario has the exact same full schedule as the guide engine`, async () => {
    const app = await loadApplication({ language, search: simulationState.simulationSearch(scenario) });
    const calculation = app.calculations.at(-1);
    assert.ok(calculation);
    assert.equal(calculation.config.ratePercent, scenario.ratePercent);
    const expected = finance.simulateComparison({
      financedCents: scenario.amountCents, term: scenario.term, system: scenario.system,
      monthlyRate: finance.monthlyRateFromPercent(scenario.ratePercent, 'annual', 'effective'),
      monthlyExtraCostCents: 0, firstDueDate: null, correctionMode: 'none', extraPayments: [],
    });
    assert.deepEqual(JSON.parse(JSON.stringify(calculation.result)), expected);
    assert.equal(calculation.result.current.stats.totalPaidCents, 128306005);
    // Reload the actual persisted field strings, as happens on a language switch.
    await app.element('#simulation-form').dispatch('input', { target: app.element('#term') });
    await app.settle();
    const reloaded = await loadApplication({ language: language === 'en' ? 'es' : 'en', storage: app.storage });
    assert.equal(reloaded.calculations.at(-1).config.ratePercent, scenario.ratePercent);
    assert.equal(reloaded.calculations.at(-1).result.current.stats.totalPaidCents, 128306005);
  });

  test(`${language}: plotted composition and tooltip equal the actual monthly payment`, async () => {
    const app = await loadApplication({ language, bcbData: bcb });
    const composition = app.charts.get('composition-chart');
    assert.ok(composition, 'actual application creates the chart');
    const rows = app.calculations.at(-1).result.current.installments;
    assert.equal(composition.data.datasets.length, 4);
    for (const row of rows) {
      const plottedCents = Math.round(composition.data.datasets.reduce((sum, dataset) => sum + dataset.data[row.number], 0) * 100);
      assert.equal(plottedCents, row.totalPaymentCents, `month ${row.number}`);
    }
    assert.ok(rows[0].correctionCents > 0);
    const label = composition.options.plugins.tooltip.callbacks.beforeBody([{ dataIndex: 1, parsed: { y: 1 } }]);
    assert.equal(label, `${app.context.FinancingI18n.t('charts.monthlyTotal')}: ${app.context.FinancingI18n.formatCurrency(rows[0].totalPaymentCents)}`);
    assert.equal(composition.options.plugins.tooltip.callbacks.beforeBody([]), undefined);
    assert.ok(app.charts.get('costs-chart').data.datasets.some((dataset) => (
      dataset.label === app.context.FinancingI18n.t('charts.accumulatedCorrection')
    )), 'monetary correction remains visible in accumulated costs');
  });

  test(`${language}: comparison form reads and preserves three-decimal correction`, async () => {
    const app = await loadApplication({ language, page: 'comparison' });
    const input = app.element('#comparison-correction-rate');
    input.value = language === 'en' ? '1.005' : '1,005';
    await input.dispatch('blur');
    await app.element('#comparison-form').dispatch('change');
    await app.settle();
    assert.ok(app.calculations.length);
    assert.equal(app.calculations.at(-1).config.monthlyCorrectionRate, 1.005 / 100);
    assert.equal(app.context.FinancingI18n.parseRatePercent(input.value), 1.005);
  });

  for (const system of ['sac', 'price']) {
    for (const correctionMode of ['fixed', 'custom']) {
      test(`${language}/${system}/${correctionMode}: URL correction rates retain precision through the real form`, async () => {
        const state = {
          ...scenario, system, term: 24, ratePercent: 1.005, ratePeriod: 'monthly',
          correction: { mode: correctionMode, monthlyRatePercent: 0.176212345678,
            monthlyRatesPercent: [0.123456789012, 0.135791357913] },
        };
        const app = await loadApplication({ language, search: simulationState.simulationSearch(state) });
        const calculation = app.calculations.at(-1);
        assert.ok(calculation);
        assert.equal(calculation.config.ratePercent, state.ratePercent);
        const expected = finance.simulateComparison({
          financedCents: state.amountCents, term: state.term, system,
          monthlyRate: state.ratePercent / 100, monthlyExtraCostCents: 0, firstDueDate: null,
          correctionMode, monthlyCorrectionRate: correctionMode === 'fixed' ? state.correction.monthlyRatePercent / 100 : 0,
          monthlyCorrectionRates: correctionMode === 'custom' ? state.correction.monthlyRatesPercent.map((rate) => rate / 100) : [],
          extraPayments: [],
        });
        assert.deepEqual(JSON.parse(JSON.stringify(calculation.result)), expected);
      });
    }
  }
}
