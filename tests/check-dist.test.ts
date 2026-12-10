// Tests the guard itself: scripts/check-dist.mjs must pass a good site and
// must fail each kind of broken site. Runs the real script against fake sites in a temp dir.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../scripts/check-dist.mjs', import.meta.url));
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const page = (body = '', head = '') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">${head}<title>t</title></head><body>${body}</body></html>`;

// A small curriculum: grade 1 has two units, grade 2 has one.
const curriculum = `
subject: maths
grades: [1, 2]
units:
  - {grade: 1, topic: counting}
  - {grade: 1, topic: shapes}
  - {grade: 2, topic: counting}
`;

const card = (key: string) => `<li data-unit="${key}">${key}</li>`;
const termRow = (key: string) => `<tr data-term-unit="${key}"><td>${key}</td></tr>`;
const gradeMap = (keys: string[], termKeys = keys) =>
  page(`<a href="/za/xh/maths/">Maths</a><ul>${keys.map(card).join('')}</ul><table>${termKeys.map(termRow).join('')}</table>`);

const goodSite = (): Record<string, string> => ({
  'index.html': page('<a href="/about/">About</a><a href="/za/xh/">isiXhosa</a>', '<link rel="icon" href="/favicon.svg">'),
  'about/index.html': page('<a href="/">Home</a>'),
  '404.html': page('<a href="/">Home</a>'),
  'za/xh/index.html': page('<a href="/">Home</a><a href="/za/xh/maths/">Maths</a><a href="https://example.org/">outside link</a>'),
  'za/xh/maths/index.html': page('<a href="/za/xh/maths/grade1/">Grade 1</a><a href="/za/xh/maths/words/">Words</a>'),
  'za/xh/maths/words/index.html': page('<a href="/za/xh/maths/">Maths</a>'),
  'za/xh/maths/grade1/index.html': gradeMap(['1/counting', '1/shapes']),
  'za/xh/maths/grade2/index.html': gradeMap(['2/counting']),
  'favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  CNAME: 'kwetuwords.com\n',
});

function run(dist: Record<string, string>) {
  const base = mkdtempSync(path.join(tmpdir(), 'kwetu-check-'));
  tempDirs.push(base);
  const distDir = path.join(base, 'dist');
  const contentDir = path.join(base, 'content');
  const write = (dir: string, files: Record<string, string>) => {
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(dir, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  };
  const curriculumDir = path.join(base, 'curriculum');
  write(distDir, dist);
  write(contentDir, { 'za/xh/meta.json': '{}' });
  write(curriculumDir, { 'za/maths.yaml': curriculum, 'topics/maths.yaml': 'subject: maths\n' });
  const result = spawnSync(process.execPath, [script, distDir, contentDir, curriculumDir], { encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('scripts/check-dist.mjs', () => {
  it('passes a good site', () => {
    const result = run(goodSite());
    expect(result.output).toMatch(/check-dist: OK, 8 pages/);
    expect(result.output).toMatch(/2 grade maps show all 3 curriculum units/);
    expect(result.status).toBe(0);
  });

  const broken: [string, (site: Record<string, string>) => void, RegExp][] = [
    ['a page without noindex', (s) => (s['about/index.html'] = '<!doctype html><html lang="en"><head></head><body></body></html>'), /noindex/],
    ['a page without lang', (s) => (s['about/index.html'] = page().replace('<html lang="en">', '<html>')), /lang attribute/],
    ['an external script', (s) => (s['index.html'] = page('', '<script src="https://cdn.example.com/x.js"></script>')), /external resource/],
    ['an external stylesheet', (s) => (s['index.html'] = page('', '<link rel="stylesheet" href="//fonts.example.com/a.css">')), /external resource/],
    ['an external font in inline css', (s) => (s['index.html'] = page('', '<style>@import url("https://fonts.example.com/a.css");</style>')), /external resource from CSS/],
    ['a broken internal link', (s) => (s['index.html'] = page('<a href="/nowhere/">x</a>')), /broken internal link/],
    ['a link without a trailing slash', (s) => (s['index.html'] = page('<a href="/about">x</a>')), /trailing slash/],
    ['a relative link', (s) => (s['index.html'] = page('<a href="about/">x</a>')), /must be absolute/],
    ['a page over 100 KB', (s) => (s['about/index.html'] = page(`<!-- ${'x'.repeat(101 * 1024)} -->`)), /limit is 100 KB/],
    ['a cookie', (s) => (s['index.html'] = page('<script>document.cookie="a=1"</script>')), /document\.cookie/],
    ['an analytics script', (s) => (s['index.html'] = page('<script>var u="https://www.googletagmanager.com/gtag/js"</script>')), /analytics/],
    ['a robots.txt that blocks crawlers', (s) => (s['robots.txt'] = 'User-agent: *\nDisallow: /\n'), /must not block crawlers/],
    ['a wrong CNAME', (s) => (s['CNAME'] = 'example.com\n'), /must contain "kwetuwords.com"/],
    ['a missing CNAME', (s) => delete s['CNAME'], /CNAME/],
    ['a language without a listing page', (s) => delete s['za/xh/index.html'], /required page was not built/],
    ['a missing 404 page', (s) => delete s['404.html'], /required page was not built/],
    ['a missing subject page', (s) => delete s['za/xh/maths/index.html'], /maths\/index\.html: required page was not built/],
    ['a missing glossary page', (s) => delete s['za/xh/maths/words/index.html'], /words\/index\.html: required page was not built/],
    ['a missing grade page', (s) => delete s['za/xh/maths/grade2/index.html'], /grade2\/index\.html: required page was not built/],
    ['a grade map without one of its units', (s) => (s['za/xh/maths/grade1/index.html'] = gradeMap(['1/counting'], ['1/counting', '1/shapes'])), /missing unit 1\/shapes \(By strand\)/],
    ['a unit shown twice', (s) => (s['za/xh/maths/grade1/index.html'] = gradeMap(['1/counting', '1/shapes', '1/shapes'])), /shows unit 1\/shapes 2 times/],
    ['a unit missing from the term view', (s) => (s['za/xh/maths/grade1/index.html'] = gradeMap(['1/counting', '1/shapes'], ['1/counting'])), /missing unit 1\/shapes \(By term\)/],
    ['a unit of another grade', (s) => (s['za/xh/maths/grade2/index.html'] = gradeMap(['2/counting', '1/shapes'])), /1\/shapes, which is not a grade 2 unit/],
  ];

  it.each(broken)('fails on %s', (_name, mutate, expected) => {
    const site = goodSite();
    mutate(site);
    const result = run(site);
    expect(result.output).toMatch(expected);
    expect(result.status).toBe(1);
  });

  it('allows a robots.txt that blocks nothing', () => {
    const site = goodSite();
    site['robots.txt'] = 'User-agent: *\nDisallow:\n';
    expect(run(site).status).toBe(0);
  });
});
