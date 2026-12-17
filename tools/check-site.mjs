// Inspect the actual files Vercel receives, before any client-side script runs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window({ settings: { disableJavaScriptEvaluation: true } });
const parser = new window.DOMParser();
const base = process.env.SITE_BASE ?? '/beat-ui/';
const origin = 'https://www.2lab.ai/beat-ui';
const routes = ['', 'minimal', 'reef'];
const file = (name) => join('site-dist', base, name);
const read = (name) => readFileSync(file(name), 'utf8');
const pages = routes.map((slug) => parser.parseFromString(read(`${slug}/index.html`), 'text/html'));

for (const [index, page] of pages.entries()) {
  const slug = routes[index];
  const canonical = slug ? `${origin}/${slug}` : origin;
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
