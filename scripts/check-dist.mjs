// Checks the built site in dist/ against the rules in CLAUDE.md, and that every grade map
// shows every unit of the curriculum (read here on its own, not through the site code).
// Usage: node scripts/check-dist.mjs [distDir] [contentDir] [curriculumDir]
// Exits with code 1 when anything is wrong.
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.resolve(process.argv[2] ?? path.join(root, 'dist'));
const contentDir = path.resolve(process.argv[3] ?? path.join(root, 'content'));
const curriculumDir = path.resolve(process.argv[4] ?? path.join(root, 'curriculum'));

const MAX_PAGE_BYTES = 100 * 1024; // HTML plus everything it loads
const DOMAIN = 'kwetuwords.com';

// Things that must never appear in the shipped pages or scripts (CLAUDE.md rule 5).
const FORBIDDEN_CODE = [
  [/document\s*\.\s*cookie/, 'document.cookie (no cookies)'],
  [/sendBeacon/, 'navigator.sendBeacon (no tracking)'],
  [
    /googletagmanager|google-analytics|gtag\s*\(|plausible|matomo|hotjar|clarity\.ms|fullstory|mixpanel|segment\.(com|io)|facebook\.net|doubleclick/i,
    'an analytics or ads script',
  ],
];

const errors = [];
const fail = (file, message) => errors.push(`${path.relative(process.cwd(), file) || file}: ${message}`);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

function attrsOf(tag) {
  const attrs = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

const isExternal = (url) => /^(https?:)?\/\//i.test(url.trim());

/** Map a root-relative URL to the file GitHub Pages would serve, or null. */
function resolveInternal(url) {
  const pathname = decodeURI(url.split(/[?#]/)[0]);
  if (pathname.endsWith('/')) {
    const file = path.join(distDir, pathname, 'index.html');
    return existsSync(file) ? file : null;
  }
  const file = path.join(distDir, pathname);
  return existsSync(file) && path.extname(file) !== '' ? file : null;
}

async function checkHtml(file) {
  const html = await readFile(file, 'utf8');
  let bytes = Buffer.byteLength(html);
  const counted = new Set();

  if (!/<html[^>]*\slang\s*=\s*["'][^"']+["']/i.test(html)) fail(file, 'missing lang attribute on <html>');

  const robots = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((m) => attrsOf(m[0]))
    .find((a) => a.name?.toLowerCase() === 'robots');
  if (!robots || !/\bnoindex\b/i.test(robots.content ?? '')) fail(file, 'missing <meta name="robots" content="noindex">');

  for (const m of html.matchAll(/<(script|link|img|iframe|source|video|audio|embed|object|track|input)\b[^>]*>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = attrsOf(m[0]);
    const rel = (attrs.rel ?? '').toLowerCase();
    const refs = [];
    if (tag === 'link') {
      if (rel !== 'canonical' && rel !== 'alternate' && attrs.href) refs.push(attrs.href);
    } else {
      for (const key of ['src', 'data', 'poster']) if (attrs[key]) refs.push(attrs[key]);
      if (attrs.srcset) refs.push(...attrs.srcset.split(',').map((s) => s.trim().split(/\s+/)[0]));
    }
    for (const ref of refs) {
      if (ref.startsWith('data:')) continue;
      if (isExternal(ref)) {
        fail(file, `loads an external resource: ${ref}`);
        continue;
      }
      const target = ref.startsWith('/') ? resolveInternal(ref) : null;
      if (!target) {
        fail(file, `loads a missing or relative resource: ${ref}`);
        continue;
      }
      if (!counted.has(target)) {
        counted.add(target);
        bytes += (await stat(target)).size;
      }
    }
  }

  // External loads from inline <style> or style="" attributes.
  if (/@import\s+(url\()?\s*['"]?(https?:)?\/\//i.test(html) || /url\(\s*['"]?(https?:)?\/\//i.test(html)) {
    fail(file, 'loads an external resource from CSS');
  }

  for (const [pattern, label] of FORBIDDEN_CODE) {
    if (pattern.test(html)) fail(file, `contains ${label}`);
  }

  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const href = attrsOf(m[0]).href;
    if (href === undefined || href.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(href)) continue;
    if (!href.startsWith('/') || href.startsWith('//')) {
      fail(file, `link must be absolute (start with "/"): ${href}`);
      continue;
    }
    const pathname = href.split(/[?#]/)[0];
    if (!pathname.endsWith('/') && path.extname(pathname) === '') {
      fail(file, `internal link needs a trailing slash: ${href}`);
    } else if (!resolveInternal(href)) {
      fail(file, `broken internal link: ${href}`);
    }
  }

  if (bytes > MAX_PAGE_BYTES) {
    fail(file, `page weighs ${(bytes / 1024).toFixed(1)} KB with its assets; limit is ${MAX_PAGE_BYTES / 1024} KB`);
  }
  return bytes;
}

async function main() {
  if (!existsSync(distDir)) {
    console.error(`dist not found: ${distDir}. Run "npm run build" first.`);
    process.exit(1);
  }
  const files = await walk(distDir);
  const pages = files.filter((f) => f.endsWith('.html'));

  // Languages found in content/ and curricula found in curriculum/<country>/<subject>.yaml.
  const languages = [];
  if (existsSync(contentDir)) {
    for (const country of await readdir(contentDir, { withFileTypes: true })) {
      if (!country.isDirectory()) continue;
      for (const language of await readdir(path.join(contentDir, country.name), { withFileTypes: true })) {
        if (language.isDirectory() && existsSync(path.join(contentDir, country.name, language.name, 'meta.json'))) {
          languages.push({ country: country.name, language: language.name });
        }
      }
    }
  }
  const curricula = [];
  if (existsSync(curriculumDir)) {
    for (const country of await readdir(curriculumDir, { withFileTypes: true })) {
      if (!country.isDirectory() || country.name === 'topics') continue;
      for (const file of await readdir(path.join(curriculumDir, country.name))) {
        if (!file.endsWith('.yaml')) continue;
        const data = parseYaml(await readFile(path.join(curriculumDir, country.name, file), 'utf8'));
        curricula.push({ country: country.name, subject: file.replace(/\.yaml$/, ''), grades: data?.grades ?? [], units: data?.units ?? [] });
      }
    }
  }

  // Required pages: the fixed ones, and for each language its top page and its subject pages.
  const required = ['index.html', '404.html', 'about/index.html'];
  const gradeMaps = [];
  for (const { country, language } of languages) {
    required.push(`${country}/${language}/index.html`);
    for (const cur of curricula.filter((c) => c.country === country)) {
      const base = `${country}/${language}/${cur.subject}`;
      required.push(`${base}/index.html`, `${base}/words/index.html`);
      for (const grade of cur.grades) {
        const rel = `${base}/grade${grade}/index.html`;
        required.push(rel);
        gradeMaps.push({ rel, grade, units: cur.units.filter((u) => u.grade === grade).map((u) => `${grade}/${u.topic}`) });
      }
    }
  }
  for (const rel of required) {
    if (!existsSync(path.join(distDir, rel))) fail(path.join(distDir, rel), 'required page was not built');
  }

  // Every grade map shows each unit of its grade once in "By strand" and at least once in "By term".
  let mappedUnits = 0;
  for (const { rel, grade, units } of gradeMaps) {
    const file = path.join(distDir, rel);
    if (!existsSync(file)) continue;
    const html = await readFile(file, 'utf8');
    const cards = [...html.matchAll(/\sdata-unit="([^"]*)"/g)].map((m) => m[1]);
    const termed = new Set([...html.matchAll(/\sdata-term-unit="([^"]*)"/g)].map((m) => m[1]));
    for (const key of units) {
      const n = cards.filter((c) => c === key).length;
      if (n === 0) fail(file, `grade map is missing unit ${key} (By strand)`);
      else if (n > 1) fail(file, `grade map shows unit ${key} ${n} times (By strand)`);
      if (!termed.has(key)) fail(file, `grade map is missing unit ${key} (By term)`);
    }
    for (const key of new Set([...cards, ...termed])) {
      if (!units.includes(key)) fail(file, `grade map shows ${key}, which is not a grade ${grade} unit of the curriculum`);
    }
    mappedUnits += units.length;
  }

  const cname = path.join(distDir, 'CNAME');
  if (!existsSync(cname)) fail(cname, 'missing (needed for the custom domain)');
  else if ((await readFile(cname, 'utf8')).trim() !== DOMAIN) fail(cname, `must contain "${DOMAIN}"`);

  const robotsTxt = path.join(distDir, 'robots.txt');
  if (existsSync(robotsTxt) && /^\s*Disallow:\s*\S/im.test(await readFile(robotsTxt, 'utf8'))) {
    fail(robotsTxt, 'must not block crawlers: they could never read the noindex tag');
  }

  for (const file of files.filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))) {
    const code = await readFile(file, 'utf8');
    for (const [pattern, label] of FORBIDDEN_CODE) {
      if (pattern.test(code)) fail(file, `contains ${label}`);
    }
  }

  let heaviest = { bytes: 0, file: '' };
  for (const page of pages) {
    const bytes = await checkHtml(page);
    if (bytes > heaviest.bytes) heaviest = { bytes, file: page };
  }

  if (errors.length > 0) {
    console.error(`check-dist: ${errors.length} problem(s)\n` + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(
    `check-dist: OK, ${pages.length} pages. All have noindex and lang, none loads anything external, ` +
      `no broken links. ${gradeMaps.length} grade maps show all ${mappedUnits} curriculum units. ` +
      `Heaviest: ${path.relative(distDir, heaviest.file)} ` +
      `${(heaviest.bytes / 1024).toFixed(1)} KB (limit ${MAX_PAGE_BYTES / 1024} KB).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
