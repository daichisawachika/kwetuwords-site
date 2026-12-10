// Astro-side loading of content/. Kept thin; the logic lives in catalog.ts.
import { getCollection } from 'astro:content';
import { buildCatalog } from './catalog';

export async function loadCatalog() {
  const [languages, units] = await Promise.all([getCollection('languages'), getCollection('units')]);
  return buildCatalog(languages, units);
}
