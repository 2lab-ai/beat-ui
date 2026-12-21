import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import type { Connect, HtmlTagDescriptor, Plugin } from 'vite';
import { esc } from '../src/math';

const analytics = readFileSync(new URL('./ga4.js', import.meta.url), 'utf8');
const home = 'https://www.2lab.ai/beat-ui';
const repository = 'https://github.com/2lab-ai/beat-ui';
const pages = {
  examples: {
    title: 'Beat-synced visuals in TypeScript | @2lab.ai/beat-ui',
    description:
      'Use one Web Audio clock for music, live code and animation. Explore 12 zero-dependency TypeScript patterns, a drum loop and an ASCII reef.',
    alt: 'Beat UI live code, drum grid and pitch roll over the ASCII reef',
  },
  minimal: {
    title: 'Minimal | A 124 BPM drum loop and beat grid | Beat UI',
    description:
      'Follow a 124 BPM kick as hi-hats and claps join in. See how BeatClock keeps the Web Audio drum loop, live code and 16-step grid in sync.',
    alt: 'Minimal shows the drum pattern in code and a 16-step beat grid',
  },
  reef: {
    title: 'Reef | ASCII sharks and live code at 140 BPM | Beat UI',
    description:
      'Play a 140 BPM track and watch three ASCII sharks hunt on the drop. Follow the score in live code, a beat grid and a pitch roll, or trigger the drop yourself.',
    alt: 'ASCII sharks circling a speaker float in the Reef music visualizer',
  },
};

export function docs(base: string): Plugin {
  // Serve the same directory indexes as Vercel when Next strips the trailing slash.
  const paths = new Set([base.slice(0, -1), `${base}minimal`, `${base}reef`]);
  const routes: Connect.NextHandleFunction = (req, _res, next) => {
    const path = req.url?.split('?')[0];
    if (path && paths.has(path)) {
      req.url = req.url?.replace(path, `${path}/index.html`);
    }
    next();
  };

  return {
    name: 'beat-ui-docs',
    configureServer: ({ middlewares }) => void middlewares.use(routes),
    configurePreviewServer: ({ middlewares }) => void middlewares.use(routes),
    transformIndexHtml(html, { filename }) {
      const key = basename(dirname(filename)) as keyof typeof pages;
      const { title, description, alt } = pages[key];
      const url = key === 'examples' ? home : `${home}/${key}`;
      const image = `${home}/cards/${key}.jpg`;
      const data = {
        '@context': 'https://schema.org',
        '@id': url,
        '@type': key === 'examples' ? 'CollectionPage' : 'WebPage',
        url,
        name: title,
        description,
        image,
        inLanguage: 'en',
        ...(key === 'examples'
          ? { hasPart: [{ '@id': `${home}/minimal` }, { '@id': `${home}/reef` }] }
          : { isPartOf: { '@id': home } }),
        mainEntity: {
          '@type': 'SoftwareSourceCode',
          name: key === 'examples' ? '@2lab.ai/beat-ui' : `@2lab.ai/beat-ui/examples/${key}`,
          programmingLanguage: 'TypeScript',
          codeRepository: repository,
          url: key === 'examples' ? repository : `${repository}/tree/main/examples/${key}`,
        },
      };
      const tags: HtmlTagDescriptor[] = [
        { tag: 'title', children: esc(title) },
        { tag: 'script', attrs: { 'data-canonical': url, 'data-title': title }, children: analytics },
        { tag: 'link', attrs: { rel: 'canonical', href: url } },
        { tag: 'meta', attrs: { name: 'description', content: description } },
        { tag: 'meta', attrs: { property: 'og:type', content: 'website' } },
        { tag: 'meta', attrs: { property: 'og:url', content: url } },
        { tag: 'meta', attrs: { property: 'og:site_name', content: 'Beat UI' } },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          children: JSON.stringify(data).replaceAll('<', '\\u003c'),
        },
      ];
      for (const [name, content] of Object.entries({ title, description, image, 'image:alt': alt })) {
        tags.push({ tag: 'meta', attrs: { property: `og:${name}`, content } });
        tags.push({ tag: 'meta', attrs: { name: `twitter:${name}`, content } });
      }
      tags.push(
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
      );
      return { html, tags: tags.map((tag) => ({ ...tag, injectTo: 'head' })) };
    },
  };
}
