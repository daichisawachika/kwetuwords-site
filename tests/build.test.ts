// The real `astro build` must stop when the data is broken on purpose (docs/SPEC.md 13, M2).
// Each case copies the project to a temp folder, breaks one thing, and builds it there.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/** A copy of the project. node_modules is a real folder of links, so Astro's caches stay in the copy. */
function copyProject() {
  const dir = mkdtempSync(path.join(tmpdir(), 'kwetu-build-'));
  tempDirs.push(dir);
  for (const name of ['astro.config.mjs', 'tsconfig.json', 'package.json', 'src', 'public', 'curriculum', 'content']) {
    cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  }
  mkdirSync(path.join(dir, 'node_modules'));
  for (const name of readdirSync(path.join(root, 'node_modules'))) {
    if (['.astro', '.vite', '.cache'].includes(name)) continue;
    symlinkSync(path.join(root, 'node_modules', name), path.join(dir, 'node_modules', name));
  }
  return dir;
}

function edit(dir: string, file: string, change: (text: string) => string) {
  const full = path.join(dir, file);
  const before = readFileSync(full, 'utf8');
  const after = change(before);
  if (after === before) throw new Error(`the test did not change ${file}`);
  writeFileSync(full, after);
}

function build(dir: string) {
  const result = spawnSync(process.execPath, [path.join(dir, 'node_modules/astro/bin/astro.mjs'), 'build'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production', ASTRO_TELEMETRY_DISABLED: '1' },
    timeout: 120_000,
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('astro build', { timeout: 150_000 }, () => {
  it('builds the unchanged copy (so the failures below come from the breakage)', () => {
    const dir = copyProject();
    const result = build(dir);
    expect(result.output).not.toMatch(/data check failed/);
    expect(result.status).toBe(0);
    expect(existsSync(path.join(dir, 'dist/za/xh/maths/grade6/index.html'))).toBe(true);
  });

  const broken: [string, (dir: string) => void, RegExp][] = [
    [
      'term times that no longer add up to the CAPS time',
      (dir) => edit(dir, 'curriculum/za/maths.yaml', (t) => t.replace('per_term: 40', 'per_term: 41')),
      /plan grade 1 term 1: times add up to 40 lessons, but a term has 41/,
    ],
    [
      'a unit with an unknown topic',
      (dir) => edit(dir, 'curriculum/za/maths.yaml', (t) => t.replace(/(\n\s+topic:\s*)[a-z0-9-]+/, '$1not-a-topic')),
      /unknown topic "not-a-topic"/,
    ],
    [
      'a title cut at a comma (an empty value)',
      (dir) => edit(dir, 'curriculum/topics/maths.yaml', (t) => t.replace('title: "Coin, die or spinner"', 'title: Coin, die or spinner')),
      /curriculum\/topics\/maths.yaml: 1 value\(s\) are empty:[\s\S]*models\[38\] "chance": "die or spinner" has no value \(title read as "Coin"\)/,
    ],
    [
      'a key the format does not have',
      (dir) => edit(dir, 'curriculum/za/maths.yaml', (t) => t.replace(/^grade_label: .*$/m, '$&\ncolour: blue')),
      /colour/,
    ],
    [
      'a unit description for a unit not in the curriculum',
      (dir) => {
        mkdirSync(path.join(dir, 'content/za/xh/maths/grade6'), { recursive: true });
        writeFileSync(path.join(dir, 'content/za/xh/maths/grade6/no-such-unit.json'), JSON.stringify({ status: 'draft', lessons: [], sources: [] }));
      },
      /there is no unit "no-such-unit" in grade 6/,
    ],
    [
      'a file in content/ that no page reads',
      (dir) => writeFileSync(path.join(dir, 'content/za/xh/fractions.json'), '{}'),
      /content\/za\/xh\/fractions.json: no page reads this file/,
    ],
  ];

  it.each(broken)('stops on %s', (_name, breakIt, expected) => {
    const dir = copyProject();
    breakIt(dir);
    const result = build(dir);
    expect(result.output).toMatch(expected);
    expect(result.status).not.toBe(0);
    expect(existsSync(path.join(dir, 'dist/za/xh/maths/grade6/index.html'))).toBe(false);
  });
});
