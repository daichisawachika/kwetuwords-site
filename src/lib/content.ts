// Astro-side loading. Kept thin: the logic and the checks live in catalog.ts and checks.ts.
import { getCollection } from 'astro:content';
import { buildSite, type CountrySite } from './catalog';
import { unexpectedContentFiles } from './checks';

/** Skill ids that have a question generator: src/practice/<topic>/<skill>.ts -> "<topic>.<skill>". */
const generators = new Set(
  Object.keys(import.meta.glob('/src/practice/*/*.ts')).map((path) =>
    path.replace(/^\/src\/practice\/([^/]+)\/([^/]+)\.ts$/, '$1.$2'),
  ),
);

const printed = new Set<string>();
let cached: Promise<CountrySite[]> | undefined;

/** Everything the pages need. Throws (and so stops the build) when the data breaks a rule. */
export function loadSite(): Promise<CountrySite[]> {
  if (import.meta.env.DEV) return build();
  return (cached ??= build());
}

async function build(): Promise<CountrySite[]> {
  const [languages, topics, curricula, units, words, translations, files] = await Promise.all([
    getCollection('languages'),
    getCollection('topics'),
    getCollection('curricula'),
    getCollection('units'),
    getCollection('words'),
    getCollection('translations'),
    getCollection('contentFiles'),
  ]);
  const result = buildSite({ languages, topics, curricula, units, words, translations, generators });
  for (const path of unexpectedContentFiles(files.map((f) => f.id))) {
    result.errors.push(`content/${path}: no page reads this file (wrong name or folder?)`);
  }

  for (const warning of result.warnings) {
    if (printed.has(warning)) continue;
    printed.add(warning);
    console.warn(`[kwetuwords] warning: ${warning}`);
  }
  if (result.errors.length > 0) {
    throw new Error(
      `KwetuWords data check failed with ${result.errors.length} problem(s):\n` +
        result.errors.map((e) => `  - ${e}`).join('\n'),
    );
  }
  return result.countries;
}
