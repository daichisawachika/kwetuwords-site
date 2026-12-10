// Builds the country > language > grade > unit listing from content/.
// Pure functions: the Astro-specific loading lives in content.ts.
import type { LanguageMeta, Sentence, Term, Unit, UnitStatus } from './schema';

export interface Entry<T> {
  /** Collection id, i.e. the path under content/ without ".json". */
  id: string;
  data: T;
}

export interface UnitSummary {
  slug: string;
  grade: number;
  status: UnitStatus;
  title: Sentence;
  url: string;
}

export interface GradeGroup {
  grade: number;
  units: UnitSummary[];
}

export interface LanguageEntry {
  meta: LanguageMeta;
  url: string;
  unitCount: number;
  grades: GradeGroup[];
}

export interface CountryEntry {
  country: string;
  country_name: string;
  languages: LanguageEntry[];
}

export const languageUrl = (country: string, language: string) => `/${country}/${language}/`;

export const unitUrl = (country: string, language: string, grade: number, slug: string) =>
  `/${country}/${language}/grade${grade}/${slug}/`;

/** `za/xh/grade6/fractions` -> { country: "za", language: "xh", grade: 6, slug: "fractions" } */
export function parseUnitId(id: string) {
  const parts = id.split('/');
  const match = parts.length === 4 ? /^grade(\d+)$/.exec(parts[2] ?? '') : null;
  if (!match) {
    throw new Error(
      `Unit file "content/${id}.json" must be at content/<country>/<language>/grade<N>/<unit>.json`,
    );
  }
  return {
    country: parts[0] as string,
    language: parts[1] as string,
    grade: Number(match[1]),
    slug: parts[3] as string,
  };
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en');

export function buildCatalog(languages: Entry<LanguageMeta>[], units: Entry<Unit>[]): CountryEntry[] {
  const countries = new Map<string, CountryEntry>();
  const languageByKey = new Map<string, LanguageEntry>();

  for (const { id, data: meta } of languages) {
    const expectedId = `${meta.country}/${meta.language}/meta`;
    if (id !== expectedId) {
      throw new Error(
        `content/${id}.json says country="${meta.country}" language="${meta.language}"; ` +
          `it must be stored at content/${expectedId}.json`,
      );
    }
    let country = countries.get(meta.country);
    if (!country) {
      country = { country: meta.country, country_name: meta.country_name, languages: [] };
      countries.set(meta.country, country);
    } else if (country.country_name !== meta.country_name) {
      throw new Error(
        `Country "${meta.country}" has two names: "${country.country_name}" and "${meta.country_name}" ` +
          `(content/${id}.json)`,
      );
    }
    const entry: LanguageEntry = {
      meta,
      url: languageUrl(meta.country, meta.language),
      unitCount: 0,
      grades: [],
    };
    country.languages.push(entry);
    languageByKey.set(`${meta.country}/${meta.language}`, entry);
  }

  for (const { id, data } of units) {
    const parsed = parseUnitId(id);
    const language = languageByKey.get(`${parsed.country}/${parsed.language}`);
    if (!language) {
      throw new Error(
        `content/${id}.json has no language: add content/${parsed.country}/${parsed.language}/meta.json`,
      );
    }
    if (data.grade !== parsed.grade) {
      throw new Error(`content/${id}.json has grade ${data.grade} but is stored in "grade${parsed.grade}"`);
    }
    let group = language.grades.find((g) => g.grade === parsed.grade);
    if (!group) {
      group = { grade: parsed.grade, units: [] };
      language.grades.push(group);
    }
    group.units.push({
      slug: parsed.slug,
      grade: parsed.grade,
      status: data.status,
      title: data.title,
      url: unitUrl(parsed.country, parsed.language, parsed.grade, parsed.slug),
    });
    language.unitCount += 1;
  }

  const result = [...countries.values()].sort((a, b) => byText(a.country_name, b.country_name));
  for (const country of result) {
    country.languages.sort((a, b) => byText(a.meta.language_name, b.meta.language_name));
    for (const language of country.languages) {
      language.grades.sort((a, b) => a.grade - b.grade);
      for (const group of language.grades) {
        group.units.sort((a, b) => byText(a.title.en, b.title.en));
      }
    }
  }
  return result;
}

/**
 * The home-language text of a sentence or term, or null when it must not be shown.
 * Draft units show everything; published units show only verified text.
 * When this returns null the page shows the English text instead, in every display mode.
 */
export function localText(unitStatus: UnitStatus, item: Pick<Sentence | Term, 'local' | 'status'>): string | null {
  if (unitStatus === 'draft') return item.local;
  return item.status === 'verified' ? item.local : null;
}
