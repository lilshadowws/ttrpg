import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Puts the licences of all fonts next to the built page. The licence of most fonts asks for that. */
export function fontLicences(): Plugin {
  return {
    name: 'font-licences',
    apply: 'build',
    generateBundle() {
      const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
      const fonts = Object.keys(dependencies).filter((name) => name.startsWith('@fontsource'));
      const texts = fonts.map((name) => {
        const folder = join('node_modules', name);
        const file = existsSync(folder) ? readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry)) : undefined;
        if (!file) throw new Error(`${name} has no licence file`);
        return `${'='.repeat(80)}\n${name.replace(/^@fontsource(-variable)?\//, '')}\n${'='.repeat(80)}\n\n${readFileSync(join(folder, file), 'utf8').trim()}\n`;
      });
      this.emitFile({ type: 'asset', fileName: 'licences-fonts.txt', source: texts.join('\n\n') });
    },
  };
}
