import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/** What the first screen needs. Everything else is downloaded later, when nobody is waiting. */
const FIRST_FONTS = /(grenze-gotisch|hanken-grotesk)-latin-wght-normal/;

/** Writes the service worker, which keeps the app in the browser so that it opens without internet. */
export function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = readdirSync('public', { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => relative('public', join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
        const entry = Object.values(bundle).find((file) => file.type === 'chunk' && file.isEntry);
        if (entry?.type !== 'chunk') throw new Error('The app has no entry file');
        const first = new Set(['index.html', 'manifest.webmanifest', 'favicon.svg']);
        const add = (name: string) => {
          if (first.has(name)) return;
          first.add(name);
          const chunk = bundle[name];
          if (chunk?.type === 'chunk') chunk.imports.forEach(add);
        };
        add(entry.fileName);
        for (const name of Object.keys(bundle)) if (/^assets\/index-[^/]*\.css$/.test(name) || FIRST_FONTS.test(name)) first.add(name);
        const all = [...new Set([...Object.keys(bundle), ...files])].filter((name) => !name.endsWith('.map')).sort();
        const missing = [...first].filter((name) => !all.includes(name));
        if (missing.length) throw new Error(`These files belong to the first screen but are not there: ${missing.join(', ')}`);

        // The names of built files change with their content. Of the others, the content itself counts.
        const hash = createHash('sha256').update(all.join('\n'));
        for (const file of files) hash.update(readFileSync(join('public', file)));
        const page = bundle['index.html'];
        if (page?.type === 'asset') hash.update(page.source);

        const list = { version: hash.digest('hex').slice(0, 12), first: [...first], rest: all.filter((name) => !first.has(name)) };
        const source = readFileSync('server/serviceWorker.js', 'utf8').replace('__FILES__', JSON.stringify(list));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}
