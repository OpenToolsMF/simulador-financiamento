'use strict';

const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const template = readFileSync(join(root, 'src/_includes/layouts/base.njk'), 'utf8');
const analyticsSource = [...template.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];

function configureAnalytics(page, referrer) {
  const context = { URL, location: new URL(page), document: { referrer } };
  context.window = context;
  vm.runInNewContext(analyticsSource, context);
  return context.dataLayer.find((event) => event[0] === 'config')[2];
}

test('real Analytics bootstrap strips scenario data from both URL channels', () => {
  const config = configureAnalytics(
    'https://example.test/es/?sim=1.secret-amount&other=secret#secret-fragment',
    'https://example.test/?sim=1.secret-amount#secret-fragment',
  );
  assert.equal(config.page_location, 'https://example.test/es/');
  assert.equal(config.page_referrer, 'https://example.test/');
  assert.equal(config.page_path, '/es/');
  assert.ok(!JSON.stringify(config).includes('secret'));
});

test('Analytics sanitizes encoded aliases, credentials and fragments without breaking ordinary attribution', () => {
  for (const referrer of [
    'https://example.test/?%73%69%6d=1.secret',
    'https://example.test/?SIM=1.secret&sim=1.other-secret',
    'https://user:secret@example.test/path?redirect=%3Fsim%3Dsecret#secret',
  ]) {
    const config = configureAnalytics('https://example.test/', referrer);
    assert.equal(config.page_referrer, `${new URL(referrer).origin}${new URL(referrer).pathname}`);
    assert.ok(!JSON.stringify(config).includes('secret'));
  }
  assert.equal(configureAnalytics('https://example.test/', 'https://search.example/article').page_referrer,
    'https://search.example/article');
  for (const referrer of ['', 'not a URL', 'javascript:secret', 'data:text/plain,secret', '//example.test/?sim=secret']) {
    assert.equal(configureAnalytics('https://example.test/', referrer).page_referrer, '');
  }
});

test('all 75 generated pages apply origin-only referrers before third-party scripts', () => {
  function htmlFiles(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
    });
  }
  const files = htmlFiles(join(root, '_site'));
  assert.equal(files.length, 75);
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const policy = html.indexOf('<meta name="referrer" content="origin">');
    assert.ok(policy > 0 && policy < html.indexOf('<script'), `${file}: policy precedes scripts`);
    assert.match(html, /page_referrer: analyticsPageUrl\(document\.referrer\)/);
  }
});
