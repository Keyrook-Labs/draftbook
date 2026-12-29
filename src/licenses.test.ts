import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** The license bundle that ships with the GitHub Pages build. Run `npm run build:pages` after editing `public/`. */
const read = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const notice = (pkg: string, file = 'LICENSE') => read(`node_modules/${pkg}/${file}`).trim();

describe('third-party licenses', () => {
  const shipped = read('docs/THIRD_PARTY_LICENSES.txt');

  it('ships one bundle: docs/ matches public/ and the repository root', () => {
    expect(shipped).toBe(read('public/THIRD_PARTY_LICENSES.txt'));
    expect(shipped).toBe(read('THIRD_PARTY_LICENSES.txt'));
  });

  it('carries the verbatim notice of every runtime dependency', () => {
    const { dependencies } = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    expect(Object.keys(dependencies)).toEqual(expect.arrayContaining(['react', 'react-dom', 'lucide-react', '@fontsource/dm-sans']));
    // react-dom runs on scheduler, so scheduler is in the bundle too.
    for (const pkg of [...Object.keys(dependencies), 'scheduler']) expect(shipped, pkg).toContain(notice(pkg));
  });

  it("carries Vite's notice for the module-preload helper it adds to the script", () => {
    const core = notice('vite', 'LICENSE.md').split('# Licenses of bundled dependencies')[0];
    expect(shipped).toContain(core.slice(core.indexOf('MIT License')).trim());
  });
});
