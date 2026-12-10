import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { languageMetaSchema, unitSchema } from './lib/schema';

// Keep the id equal to the file path (without ".json"): the URL structure and the
// language/grade consistency checks in lib/catalog.ts depend on it.
const generateId = ({ entry }: { entry: string }) => entry.replace(/\.json$/, '');

// content/<country>/<language>/meta.json
const languages = defineCollection({
  loader: glob({ pattern: '*/*/meta.json', base: './content', generateId }),
  schema: languageMetaSchema,
});

// content/<country>/<language>/grade<N>/<unit>.json
const units = defineCollection({
  loader: glob({ pattern: '*/*/grade*/*.json', base: './content', generateId }),
  schema: unitSchema,
});

export const collections = { languages, units };
