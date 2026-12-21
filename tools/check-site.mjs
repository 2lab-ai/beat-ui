// Inspect the actual files Vercel receives, before any client-side script runs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';

const window = new Window({ settings: { disableJavaScriptEvaluation: true } });
const parser = new window.DOMParser();
const base = process.env.SITE_BASE ?? '/beat-ui/';
const origin = 'https://www.2lab.ai/beat-ui';
const routes = ['', 'minimal', 'reef'];
const file = (name) => join('site-dist', base, name);
const read = (name) => readFileSync(file(name), 'utf8');
const pages = routes.map((slug) => parser.parseFromString(read(`${slug}/index.html`), 'text/html'));

// Exercise the inline script from the built HTML, without ever contacting Google.
const measurementId = 'G-R7C8CHD45C';
function visit(page, url, referrer = '', disabled = false) {
  const scripts = [...page.querySelectorAll('script[data-canonical]')];
  assert.equal(scripts.length, 1);
  const document = parser.parseFromString('<html><head></head></html>', 'text/html');
  Object.defineProperties(document, {
    currentScript: { value: scripts[0] },
    referrer: { value: referrer },
    title: { value: 'Private live title' },
  });
  const browser = { [`ga-disable-${measurementId}`]: disabled };
  runInNewContext(scripts[0].textContent, { window: browser, location: new URL(url), document, URL });
  const calls = Array.from(browser.dataLayer ?? [], (call) => Array.from(call));
  return { calls: structuredClone(calls), tags: [...document.querySelectorAll('script[src]')] };
}

for (const [index, page] of pages.entries()) {
  const slug = routes[index];
  const canonical = slug ? `${origin}/${slug}` : origin;
  test(`${canonical} queues one manual, sanitized page view before loading GA4`, () => {
    const { calls, tags } = visit(
      page,
      `${canonical}?utm_source=search&email=private@example.test#token`,
      'https://search.example/test?q=private#hash',
    );
    assert.equal(tags.length, 1);
    assert.equal(tags[0].src, `https://www.googletagmanager.com/gtag/js?id=${measurementId}`);
    assert.equal(tags[0].referrerPolicy, 'no-referrer');
    assert.equal(tags[0].async, true);
    const fields = { page_location: canonical, page_title: page.title, page_referrer: 'https://search.example' };
    assert.equal(calls[0][0], 'js');
    assert.deepEqual(calls.slice(1), [
      ['set', fields],
      [
        'config',
        measurementId,
        {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
        },
      ],
      ['event', 'page_view', { ...fields, send_to: measurementId }],
    ]);
    for (const source of ['', 'https://www.2lab.ai/private?secret', 'https://2lab.ai/account', 'file:///private']) {
      assert.equal(visit(page, canonical, source).calls.at(-1)[2].page_referrer, '');
    }
  });

  test(`${canonical} skips previews, other paths and opted-out visitors`, () => {
    const path = new URL(canonical).pathname;
    for (const url of [
      `http://localhost:5173${path}`,
      `https://preview.vercel.app${path}`,
      `https://beat-ui.2lab.ai${path}`,
      `https://2lab.ai${path}`,
      `http://www.2lab.ai${path}`,
      `${canonical}/`,
      `${origin}/missing`,
      slug ? origin : `${origin}/minimal`,
    ]) {
      assert.deepEqual(visit(page, url), { calls: [], tags: [] }, url);
    }
    assert.deepEqual(visit(page, canonical, '', true), { calls: [], tags: [] });
  });
  const meta = (key) => page.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.content;
  test(`${canonical} has one identity across search, sharing and structured data`, () => {
    assert.deepEqual(
      [...page.querySelectorAll('link[rel="canonical"]')].map((el) => el.href),
      [canonical],
    );
    assert.ok(read(`${slug}/index.html`).slice(0, 1024).includes('charset="utf-8"'));
    assert.ok(page.title && meta('description'));
    assert.equal(meta('og:url'), canonical);
    for (const name of ['og', 'twitter']) {
      assert.equal(meta(`${name}:title`), page.title);
      assert.equal(meta(`${name}:description`), meta('description'));
      const image = meta(`${name}:image`);
      assert.ok(image?.startsWith(`${origin}/`) && existsSync(file(image.slice(origin.length))));
    }
    const data = JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);
    assert.equal(data['@context'], 'https://schema.org');
    assert.equal(data.url, canonical);
    assert.equal(data.name, page.title);
    assert.equal(data.description, meta('description'));
  });

  test(`${canonical} explains the example and links to working resources before JavaScript`, () => {
    assert.ok(page.querySelector('h1')?.textContent && page.querySelector('p')?.textContent);
    const links = [...page.querySelectorAll('a[href]')].map((link) => link.getAttribute('href'));
    for (const target of routes.filter((route) => route !== slug)) {
      assert.ok(links.includes(target ? base + target : base.replace(/\/$/, '') || '/'), `Missing link to /${target}`);
    }
    assert.ok(links.some((url) => url.startsWith('https://github.com/2lab-ai/beat-ui')));
    const scripts = [...page.querySelectorAll('script[src], link[rel="modulepreload"]')];
    if (slug) assert.ok(page.querySelector('script[type="module"][src]'));
    for (const tag of scripts) {
      const url = tag.getAttribute('src') ?? tag.getAttribute('href');
      assert.ok(url.startsWith(`${base}assets/`) && existsSync(join('site-dist', url)), url);
    }
  });
}

test('the child sitemap lists just the two distinct examples, leaving the landing page in the main sitemap', () => {
  const xml = parser.parseFromString(read('sitemap.xml'), 'application/xml');
  assert.deepEqual([...xml.querySelectorAll('urlset > url > loc')].map((loc) => loc.textContent).sort(), [
    'https://www.2lab.ai/beat-ui/minimal',
    'https://www.2lab.ai/beat-ui/reef',
  ]);
  assert.equal(new Set(pages.map((page) => page.title)).size, pages.length);
});
