import { readdirSync, readFileSync } from 'node:fs';
import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { parseCurriculumYaml } from './lib/yaml';
import {
  curriculumFileSchema,
  curriculumTranslationSchema,
  languageMetaSchema,
  topicsFileSchema,
  unitContentSchema,
  wordsFileSchema,
} from './lib/schema';

// Keep the id equal to the file path (without the extension): the URLs and the
// cross-file checks in lib/ depend on it.
const generateId = ({ entry }: { entry: string }) => entry.replace(/\.json$/, '');

/**
 * Reads curriculum/**.yaml with the `yaml` package (the same parser the tests use).
 * `pick` maps a path relative to curriculum/ to an entry id, or null to skip the file.
 */
function curriculumYaml(pick: (path: string) => string | null): Loader {
  return {
    name: 'kwetu-curriculum-yaml',
    load: async ({ store, parseData, config }) => {
      const dir = new URL('curriculum/', config.root);
      store.clear();
      for (const sub of readdirSync(dir, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        for (const file of readdirSync(new URL(`${sub.name}/`, dir))) {
          const path = `${sub.name}/${file}`;
          const id = file.endsWith('.yaml') ? pick(path) : null;
          if (!id) continue;
          const url = new URL(path, dir);
          const { data, problems } = parseCurriculumYaml(readFileSync(url, 'utf8'));
          if (problems.length > 0) {
            throw new Error(
              `curriculum/${path}: ${problems.length} value(s) are empty:\n` + problems.map((p) => `  - ${p}`).join('\n'),
            );
          }
          const record = data as Record<string, unknown>;
          const filePath = `curriculum/${path}`; // relative to the project root, as Astro requires
          store.set({ id, data: await parseData({ id, data: record, filePath }), filePath });
        }
      }
    },
  };
}

function listFiles(dir: URL, prefix = ''): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = `${prefix}${entry.name}`;
    if (entry.isDirectory()) out.push(...listFiles(new URL(`${entry.name}/`, dir), `${rel}/`));
    else out.push(rel);
  }
  return out;
}

// Every path under content/, so a misplaced or misnamed file stops the build (lib/checks.ts).
const contentFiles = defineCollection({
  loader: {
    name: 'kwetu-content-files',
    load: async ({ store, config }) => {
      store.clear();
      for (const path of listFiles(new URL('content/', config.root))) store.set({ id: path, data: {} });
    },
  },
});

// curriculum/topics/<subject>.yaml -> id "<subject>"
const topics = defineCollection({
  loader: curriculumYaml((path) => /^topics\/([a-z0-9-]+)\.yaml$/.exec(path)?.[1] ?? null),
  schema: topicsFileSchema,
});

// curriculum/<country>/<subject>.yaml -> id "<country>/<subject>"
const curricula = defineCollection({
  loader: curriculumYaml((path) => {
    const m = /^([a-z]{2})\/([a-z0-9-]+)\.yaml$/.exec(path);
    return m ? `${m[1]}/${m[2]}` : null;
  }),
  schema: curriculumFileSchema,
});

// content/<country>/<language>/meta.json
const languages = defineCollection({
  loader: glob({ pattern: '*/*/meta.json', base: './content', generateId }),
  schema: languageMetaSchema,
});

// content/<country>/<language>/<subject>/grade<N>/<topic>.json
const units = defineCollection({
  loader: glob({ pattern: '*/*/*/grade*/*.json', base: './content', generateId }),
  schema: unitContentSchema,
});

// content/<country>/<language>/<subject>/words.json
const words = defineCollection({
  loader: glob({ pattern: '*/*/*/words.json', base: './content', generateId }),
  schema: wordsFileSchema,
});

// content/<country>/<language>/<subject>/curriculum.json
const translations = defineCollection({
  loader: glob({ pattern: '*/*/*/curriculum.json', base: './content', generateId }),
  schema: curriculumTranslationSchema,
});

export const collections = { topics, curricula, languages, units, words, translations, contentFiles };
