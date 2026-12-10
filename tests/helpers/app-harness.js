'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const root = join(__dirname, '../..');
const readJson = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

// A small DOM adapter for the real application scripts, not a second copy of
// their parsers or financial logic. Layout and native events remain browser QA.
async function loadApplication({ language = 'pt-BR', search = '', page = 'simulator', bcbData, trData, storage,
  sessionStorage, sessionStorageBlocked = false, basePath = '' } = {}) {
  const elements = new Map();
  const timers = new Map();
  const calculations = [];
  const charts = new Map();
  const saved = storage || new Map();
  const session = sessionStorage || new Map();
  let timerId = 0;

  function element(selector) {
    if (elements.has(selector)) return elements.get(selector);
    const attributes = new Map();
    const classes = new Set();
    const listeners = new Map();
    const node = {
      id: selector.replace(/^#/, ''), value: '', textContent: '', innerHTML: '', dataset: {}, style: {},
      classList: {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
        contains: (name) => classes.has(name),
        toggle(name, force = !classes.has(name)) { if (force) classes.add(name); else classes.delete(name); return force; },
      },
      addEventListener(type, callback) { listeners.set(type, [...(listeners.get(type) || []), callback]); },
      async dispatch(type, event = {}) {
        for (const callback of listeners.get(type) || []) await callback({ target: node, preventDefault() {}, ...event });
      },
      setAttribute: (name, value) => attributes.set(name, String(value)),
      getAttribute: (name) => attributes.get(name) ?? null,
      removeAttribute: (name) => attributes.delete(name),
      querySelector: (query) => element(`${selector} ${query}`),
      querySelectorAll: () => [],
      matches: (query) => query.split(',').some((part) => part.trim() === selector),
      getBoundingClientRect: () => ({ top: 0, bottom: 200, width: 600, height: 200 }),
      closest: () => null, focus() {}, scrollIntoView() {}, setSelectionRange() {}, remove() {}, appendChild() {},
      toDataURL: () => 'data:image/png;base64,dGVzdA==',
    };
    elements.set(selector, node);
    return node;
  }

  const routes = page === 'comparison'
    ? { 'pt-BR': '/comparar/', en: '/en/compare/', es: '/es/comparar/' }
    : { 'pt-BR': '/', en: '/en/', es: '/es/' };
  const location = new URL(`${basePath}${routes[language]}${search}`, 'https://example.test');
  location.assign = (url) => { location.href = url; };
  const document = {
    querySelector: element, querySelectorAll: () => [],
    currentScript: { src: `https://example.test/assets/js/${page === 'comparison' ? 'comparison' : 'app'}.js` },
    documentElement: {}, body: element('body'), head: element('head'), createElement: element,
  };
  element('#simulation-form').elements = { system: element('#system') };
  for (const [id, value] of Object.entries({
    term: '360', 'rate-period': 'annual', 'annual-rate-type': 'effective', 'correction-mode': 'fixed',
    system: 'sac', 'page-size': '12', 'installment-filter': 'all',
    'comparison-credit-type': 'realEstate', 'comparison-system': 'sac',
  })) element(`#${id}`).value = value;

  const context = vm.createContext({
    console, URL, URLSearchParams, Intl, Date, Buffer, TextEncoder, TextDecoder, document, location,
    history: { replaceState(_state, _title, url) { location.href = new URL(url, location).href; } },
    localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) },
    sessionStorage: {
      getItem(key) { if (sessionStorageBlocked) throw new Error('Storage blocked'); return session.get(key) ?? null; },
      setItem(key, value) { if (sessionStorageBlocked) throw new Error('Storage blocked'); session.set(key, value); },
      removeItem(key) { if (sessionStorageBlocked) throw new Error('Storage blocked'); session.delete(key); },
    },
    addEventListener() {}, requestAnimationFrame: (callback) => callback(),
    setTimeout(callback, delay) { timers.set(++timerId, { callback, delay }); return timerId; },
    clearTimeout: (id) => timers.delete(id),
    fetch: async (url) => ({ ok: true, json: async () => String(url).includes('tr-bacen')
      ? trData || readJson('assets/data/tr-bacen.json')
      : bcbData || readJson('assets/data/bcb-credit-rates.json') }),
    Chart: class Chart {
      constructor(canvas, config) {
        this.config = config; this.data = config.data; this.options = config.options;
        charts.set(canvas.id, this);
      }
      update() {} destroy() {} setActiveElements() {}
    },
  });
  context.window = context;
  for (const file of ['i18n.js', 'finance.js', 'simulation-state.js', 'chart-data.js']) {
    vm.runInContext(readFileSync(join(root, 'assets/js', file), 'utf8'), context, { filename: file });
  }
  for (const method of ['simulateComparison', 'simulate']) {
    const original = context.FinanceSimulator[method];
    context.FinanceSimulator[method] = (...args) => {
      const result = original(...args);
      calculations.push({ method, config: args[0], result });
      return result;
    };
  }
  vm.runInContext(readFileSync(join(root, 'assets/js', page === 'comparison' ? 'comparison.js' : 'app.js'), 'utf8'), context);

  async function settle() {
    for (let turn = 0; turn < 40; turn += 1) {
      await Promise.resolve();
      const pending = [...timers].filter(([, timer]) => timer.delay <= 300);
      for (const [id, timer] of pending) { timers.delete(id); timer.callback(); }
    }
  }
  await settle();
  return { element, context, calculations, charts, storage: saved, sessionStorage: session, settle };
}

module.exports = { loadApplication };
