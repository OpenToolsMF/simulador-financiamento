'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const i18n = require('../assets/js/i18n.js');

for (const language of ['pt-BR', 'en', 'es']) {
  test(`${language}: rates have decimals, money retains grouping`, () => {
    i18n.setLanguage(language);
    for (const [input, expected] of [
      ['12,095', 12.095], ['12.095', 12.095], ['1,005', 1.005], ['1.005', 1.005],
      ['0,123', 0.123], ['0.123', 0.123], ['0', 0], [' 12,095% ', 12.095],
    ]) assert.equal(i18n.parseRatePercent(input), expected, input);
    assert.equal(i18n.parseLocalizedNumber('1.000'), 1000);
    assert.equal(i18n.parseLocalizedNumber('1.000,00'), 1000);
    assert.equal(i18n.parseLocalizedNumber('1,000.00'), 1000);
    for (const input of ['', '12,095,001', '1.234,56', 'Infinity', '1e3', '12%34', 'abc12', '--12']) {
      assert.ok(Number.isNaN(i18n.parseRatePercent(input)), `reject malformed rate: ${input}`);
    }
  });

  test(`${language}: editable rates retain all numeric precision`, () => {
    i18n.setLanguage(language);
    for (const rate of [0, 1, 12.095, 14.979655, 0.176212345678, 1.005, 0.12345678901234567, 1e-30, 1e-300, 1e30, Number.MIN_VALUE]) {
      for (const minimumFractionDigits of [0, 2, 4]) {
        const formatted = i18n.formatRateInputValue(rate, { minimumFractionDigits });
        assert.equal(i18n.parseRatePercent(formatted), rate, `${rate} -> ${formatted}`);
      }
    }
    assert.equal(i18n.formatRateInputValue(Number.NaN), '');
    assert.equal(i18n.formatRateInputValue(Infinity), '');
  });
}
