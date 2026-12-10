// Builds everything the pages show from curriculum/ and content/, and runs the checks.
// Pure: the Astro-specific loading lives in content.ts.
import {
  checkCurriculum,
  checkTranslation,
  checkUnitContent,
  checkWords,
  indexTopics,
  termId,
  termsByUnit,
  unitKey,
  unitTitle,
  type TopicIndex,
} from './checks';
import type {
  CurriculumFile,
  CurriculumTranslation,
  LanguageMeta,
  Sentence,
  Source,
  Term,
  TopicsFile,
  UnitContent,
  UnitStatus,
  WordsFile,
} from './schema';

export interface Entry<T> {
  /** Collection id: the file path without its extension. */
  id: string;
  data: T;
}

/** Text shown side by side. `local` is null when only English may be shown. */
export interface Bi {
  en: string;
  local: string | null;
  /** status of the local text, when shown */
  status: Sentence['status'] | Term['status'] | null;
}

export type PageStatus = UnitStatus | 'none';

export interface UnitCard {
  key: string;
  grade: number;
  topic: string;
  strand: string;
  title: Bi;
  terms: number[];
  status: PageStatus;
  /** the unit page, only when the unit has a description in this language */
  url: string | null;
}

export interface StrandGroup {
  id: string;
  title: Bi;
  units: UnitCard[];
}

export type PlanRow =
  | { kind: 'unit'; time: number; focus?: string; unit: UnitCard }
  | { kind: 'group'; time: number; focus?: string; label: string; units: UnitCard[] }
  | { kind: 'revision' | 'assessment'; time: number };

export interface TermPlan {
  term: number;
  label: string;
  total: number;
  rows: PlanRow[];
}

export interface Counts {
  units: number;
  published: number;
  draft: number;
}

export interface GradeMap {
  grade: number;
  label: string;
  url: string;
  strands: StrandGroup[];
  terms: TermPlan[];
  counts: Counts;
  timeUnit: string;
  /** "Term" (from the curriculum's period label) */
  periodLabel: string;
  /** short term mark prefix: "T" for "Term", so T1-T4 */
  termPrefix: string;
}

export interface GlossaryEntry {
  term: Term;
  local: string | null;
}

export interface SubjectSite {
  id: string;
  title: string;
  url: string;
  wordsUrl: string;
  grades: GradeMap[];
  counts: Counts;
  words: GlossaryEntry[];
  wordSources: Source[];
}

export interface LanguageSite {
  meta: LanguageMeta;
  url: string;
  subjects: SubjectSite[];
  counts: Counts;
}

export interface CountrySite {
  country: string;
  country_name: string;
  languages: LanguageSite[];
}

export interface SiteInput {
  languages: Entry<LanguageMeta>[];
  /** id: "<subject>" (curriculum/topics/<subject>.yaml) */
  topics: Entry<TopicsFile>[];
  /** id: "<country>/<subject>" (curriculum/<country>/<subject>.yaml) */
  curricula: Entry<CurriculumFile>[];
  /** id: "<country>/<language>/<subject>/grade<N>/<topic>" */
  units: Entry<UnitContent>[];
  /** id: "<country>/<language>/<subject>/words" */
  words: Entry<WordsFile>[];
  /** id: "<country>/<language>/<subject>/curriculum" */
  translations: Entry<CurriculumTranslation>[];
  /** skill ids with a question generator in src/practice/ */
  generators: Set<string>;
}

export interface SiteResult {
  countries: CountrySite[];
  errors: string[];
  warnings: string[];
}

// ---------------------------------------------------------------- URLs

export const languageUrl = (c: string, l: string) => `/${c}/${l}/`;
export const subjectUrl = (c: string, l: string, s: string) => `/${c}/${l}/${s}/`;
export const gradeUrl = (c: string, l: string, s: string, g: number) => `/${c}/${l}/${s}/grade${g}/`;
export const unitUrl = (c: string, l: string, s: string, g: number, topic: string) => `/${c}/${l}/${s}/grade${g}/${topic}/`;
export const wordsUrl = (c: string, l: string, s: string) => `/${c}/${l}/${s}/words/`;

/** 1 lesson, 22 lessons, 1 hour. `unit` comes from the curriculum and is plural. */
export const formatTime = (n: number, unit: string) => `${n} ${n === 1 ? unit.replace(/s$/, '') : unit}`;

/**
 * The home-language text, or null when it must not be shown.
 * Draft units (and units without a page) show everything; published units show only verified text.
 */
export function localText(unitStatus: PageStatus, item: Pick<Sentence | Term, 'local' | 'status'>): string | null {
  if (unitStatus !== 'published') return item.local;
  return item.status === 'verified' ? item.local : null;
}

const byText = (a: string, b: string) => a.localeCompare(b, 'en');

/** "0 of 134 units ready · 1 draft". "Ready" means published (checked by a native speaker). */
export function readyLabel(counts: Counts) {
  if (counts.units === 0) return 'No units yet';
  const ready = `${counts.published} of ${counts.units} ${counts.units === 1 ? 'unit' : 'units'} ready`;
  return counts.draft > 0 ? `${ready} · ${counts.draft} draft` : ready;
}

/** Status shown on a unit card (SPEC 7). */
export const STATUS_LABEL: Record<PageStatus, string> = {
  published: 'Ready',
  draft: 'Draft',
  none: 'Coming soon',
};

/** True when any of these home-language texts has not been checked by a native speaker. */
export const hasUnchecked = (texts: Bi[]) => texts.some((t) => t.local !== null && t.status !== 'verified');

// ------------------------------------------------------------- building

export function buildSite(input: SiteInput): SiteResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Shared topics, one file per subject.
  const topicIndexes = new Map<string, TopicIndex>();
  for (const { id, data } of input.topics) {
    const where = `curriculum/topics/${id}.yaml`;
    if (data.subject !== id) errors.push(`${where}: subject "${data.subject}" must match the file name "${id}"`);
    const { index, errors: e } = indexTopics(data, where);
    errors.push(...e);
    topicIndexes.set(id, index);
  }

  // Curricula, one per country and subject.
  const curricula = new Map<string, { cur: CurriculumFile; index: TopicIndex }>();
  for (const { id, data } of input.curricula) {
    const where = `curriculum/${id}.yaml`;
    const [country, subject] = id.split('/');
    if (data.country !== country || data.subject !== subject) {
      errors.push(`${where}: says country "${data.country}" and subject "${data.subject}"; it must be stored at curriculum/${data.country}/${data.subject}.yaml`);
    }
    const index = topicIndexes.get(data.subject);
    if (!index) {
      errors.push(`${where}: there is no curriculum/topics/${data.subject}.yaml`);
      continue;
    }
    errors.push(...checkCurriculum(data, index, where));
    curricula.set(`${country}/${subject}`, { cur: data, index });
  }

  // Languages.
  const countries = new Map<string, CountrySite>();
  const languages = new Map<string, LanguageSite>();
  for (const { id, data: meta } of input.languages) {
    const expected = `${meta.country}/${meta.language}/meta`;
    if (id !== expected) {
      errors.push(`content/${id}.json says country "${meta.country}" and language "${meta.language}"; it must be stored at content/${expected}.json`);
      continue;
    }
    let country = countries.get(meta.country);
    if (!country) {
      country = { country: meta.country, country_name: meta.country_name, languages: [] };
      countries.set(meta.country, country);
    } else if (country.country_name !== meta.country_name) {
      errors.push(`Country "${meta.country}" has two names: "${country.country_name}" and "${meta.country_name}" (content/${id}.json)`);
    }
    const language: LanguageSite = {
      meta,
      url: languageUrl(meta.country, meta.language),
      subjects: [],
      counts: { units: 0, published: 0, draft: 0 },
    };
    country.languages.push(language);
    languages.set(`${meta.country}/${meta.language}`, language);
  }

  // Language files: check where they belong.
  const subjectOf = (id: string, file: string) => {
    const [c, l, s] = id.split('/') as [string, string, string];
    if (!languages.has(`${c}/${l}`)) {
      errors.push(`content/${id}.json: there is no content/${c}/${l}/meta.json`);
      return null;
    }
    const found = curricula.get(`${c}/${s}`);
    if (!found) {
      errors.push(`content/${id}.json: there is no curriculum/${c}/${s}.yaml for this ${file}`);
      return null;
    }
    return found;
  };

  const unitFiles = new Map<string, UnitContent>(); // "<c>/<l>/<s>/<grade>/<topic>"
  for (const { id, data } of input.units) {
    const where = `content/${id}.json`;
    const parts = id.split('/');
    const match = parts.length === 5 ? /^grade(\d+)$/.exec(parts[3] ?? '') : null;
    if (!match) {
      errors.push(`${where}: a unit must be at content/<country>/<language>/<subject>/grade<N>/<topic>.json`);
      continue;
    }
    const found = subjectOf(id, 'unit');
    if (!found) continue;
    const grade = Number(match[1]);
    const topic = parts[4] as string;
    const curUnit = found.cur.units.find((u) => u.grade === grade && u.topic === topic);
    if (!curUnit) {
      errors.push(`${where}: there is no unit "${topic}" in grade ${grade} of curriculum/${parts[0]}/${parts[2]}.yaml`);
      continue;
    }
    errors.push(...checkUnitContent({ where, unit: data, curUnit, index: found.index, generators: input.generators }));
    unitFiles.set(`${parts[0]}/${parts[1]}/${parts[2]}/${unitKey(grade, topic)}`, data);
  }

  const wordFiles = new Map<string, WordsFile>(); // "<c>/<l>/<s>"
  for (const { id, data } of input.words) {
    if (!subjectOf(id, 'glossary')) continue;
    errors.push(...checkWords(`content/${id}.json`, data));
    wordFiles.set(id.replace(/\/words$/, ''), data);
  }

  const translationFiles = new Map<string, CurriculumTranslation>(); // "<c>/<l>/<s>"
  for (const { id, data } of input.translations) {
    const found = subjectOf(id, 'translation');
    if (!found) continue;
    const base = id.replace(/\/curriculum$/, '');
    const result = checkTranslation({
      where: `content/${id}.json`,
      file: data,
      cur: found.cur,
      index: found.index,
      statusOf: (key) => unitFiles.get(`${base}/${key}`)?.status,
    });
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    translationFiles.set(base, data);
  }

  // Pages: every language gets every subject its country has a curriculum for.
  for (const language of languages.values()) {
    const { country: c, language: l } = language.meta;
    for (const [key, { cur, index }] of curricula) {
      const [country, s] = key.split('/') as [string, string];
      if (country !== c) continue;
      const base = `${c}/${l}/${s}`;
      const translation = translationFiles.get(base);
      const subject = buildSubject({
        c,
        l,
        s,
        cur,
        index,
        translation,
        unitFile: (k) => unitFiles.get(`${base}/${k}`),
        words: wordFiles.get(base),
      });
      language.subjects.push(subject);
      addCounts(language.counts, subject.counts);

      // Warnings that do not stop the build (SPEC 10.10).
      const missing = cur.units.filter((u) => !translation?.units[unitKey(u.grade, u.topic)]).length;
      if (missing > 0) {
        warnings.push(
          translation
            ? `content/${base}/curriculum.json: ${missing} of ${cur.units.length} units have no translation; they are shown in English`
            : `content/${base}/curriculum.json is missing: all ${cur.units.length} unit titles and goals are shown in English`,
        );
      }
      const glossary = new Set((wordFiles.get(base)?.terms ?? []).map((t) => t.id));
      const curriculumWords = new Set(cur.units.flatMap((u) => u.words.map(termId)));
      const notInGlossary = [...curriculumWords].filter((id) => !glossary.has(id)).length;
      if (notInGlossary > 0) {
        warnings.push(
          wordFiles.has(base)
            ? `content/${base}/words.json: ${notInGlossary} of ${curriculumWords.size} curriculum words are not in the glossary`
            : `content/${base}/words.json is missing: the glossary is empty (${curriculumWords.size} words in the curriculum)`,
        );
      }
      for (const unit of cur.units) {
        if (!unitFiles.has(`${base}/${unitKey(unit.grade, unit.topic)}`)) continue;
        const absent = unit.words.filter((w) => !glossary.has(termId(w)));
        if (absent.length > 0) {
          warnings.push(`content/${base}/words.json: unit ${unitKey(unit.grade, unit.topic)} uses words not in the glossary: ${absent.join(', ')}`);
        }
      }
    }
    language.subjects.sort((a, b) => byText(a.title, b.title));
  }

  const sorted = [...countries.values()].sort((a, b) => byText(a.country_name, b.country_name));
  for (const country of sorted) country.languages.sort((a, b) => byText(a.meta.language_name, b.meta.language_name));
  return { countries: sorted, errors, warnings };
}

function addCounts(into: Counts, from: Counts) {
  into.units += from.units;
  into.published += from.published;
  into.draft += from.draft;
}

function buildSubject(args: {
  c: string;
  l: string;
  s: string;
  cur: CurriculumFile;
  index: TopicIndex;
  translation: CurriculumTranslation | undefined;
  unitFile: (key: string) => UnitContent | undefined;
  words: WordsFile | undefined;
}): SubjectSite {
  const { c, l, s, cur, index, translation, unitFile, words } = args;
  const terms = termsByUnit(cur);
  const topicOrder = [...index.topics.keys()];
  const strandOrder = [...index.strands.keys()];

  const strandTitle = (id: string): Bi => {
    const en = index.strands.get(id)?.title ?? id;
    const t = translation?.strands[id];
    const local = t && t.en === en ? t.local : null;
    return { en, local, status: local ? t!.status : null };
  };

  const cards = new Map<string, UnitCard>();
  for (const unit of cur.units) {
    const key = unitKey(unit.grade, unit.topic);
    const file = unitFile(key);
    const status: PageStatus = file?.status ?? 'none';
    const en = unitTitle(index, unit);
    const t = translation?.units[key]?.title;
    const local = t && t.en === en ? localText(status, t) : null;
    cards.set(key, {
      key,
      grade: unit.grade,
      topic: unit.topic,
      strand: index.topics.get(unit.topic)?.strand ?? '',
      title: { en, local, status: local ? t!.status : null },
      terms: terms.get(key) ?? [],
      status,
      url: file ? unitUrl(c, l, s, unit.grade, unit.topic) : null,
    });
  }

  const shortLabel = cur.period.label.charAt(0).toUpperCase();
  const grades: GradeMap[] = [...cur.grades].sort((a, b) => a - b).map((grade) => {
    const gradeCards = [...cards.values()]
      .filter((card) => card.grade === grade)
      .sort((a, b) => topicOrder.indexOf(a.topic) - topicOrder.indexOf(b.topic));

    const strands: StrandGroup[] = strandOrder
      .map((id) => ({ id, title: strandTitle(id), units: gradeCards.filter((card) => card.strand === id) }))
      .filter((group) => group.units.length > 0);

    const termPlans: TermPlan[] = cur.plan
      .filter((entry) => entry.grade === grade)
      .sort((a, b) => a.term - b.term)
      .map((entry) => ({
        term: entry.term,
        label: `${cur.period.label} ${entry.term}`,
        total: entry.items.reduce((sum, item) => sum + item.time, 0),
        rows: entry.items.map((item): PlanRow => {
          if ('kind' in item) return { kind: item.kind, time: item.time };
          const units = item.units.map((topic) => cards.get(unitKey(grade, topic))!).filter(Boolean);
          if (units.length === 1) return { kind: 'unit', time: item.time, focus: item.focus, unit: units[0]! };
          // Several units sharing one time. In Grades 1-3, CAPS gives one total for all number topics.
          const label = item.focus
            ? units.map((u) => u.title.en).join(' and ')
            : units.every((u) => u.strand === 'number')
              ? 'Number topics'
              : units.map((u) => u.title.en).join(', ');
          return { kind: 'group', time: item.time, focus: item.focus, label, units };
        }),
      }));

    return {
      grade,
      label: `${cur.grade_label} ${grade}`,
      url: gradeUrl(c, l, s, grade),
      strands,
      terms: termPlans,
      counts: countCards(gradeCards),
      timeUnit: cur.time.find((t) => t.grades.includes(grade))?.unit ?? '',
      periodLabel: cur.period.label,
      termPrefix: shortLabel,
    };
  });

  const glossary = [...(words?.terms ?? [])]
    .sort((a, b) => byText(a.en, b.en))
    .map((term) => ({ term, local: term.local }));

  return {
    id: s,
    title: index.title,
    url: subjectUrl(c, l, s),
    wordsUrl: wordsUrl(c, l, s),
    grades,
    counts: countCards([...cards.values()]),
    words: glossary,
    wordSources: words?.sources ?? [],
  };
}

function countCards(cards: UnitCard[]): Counts {
  return {
    units: cards.length,
    published: cards.filter((card) => card.status === 'published').length,
    draft: cards.filter((card) => card.status === 'draft').length,
  };
}

/**
 * Language switch (SPEC 6): the other languages of the same country that have the same page.
 * Empty when only one language has it, so no buttons are shown.
 */
export function languageSwitch(
  country: CountrySite,
  current: string,
  pageFor: (language: LanguageSite) => string | null,
): { language: string; name: string; url: string; current: boolean }[] {
  const options = country.languages
    .map((language) => ({ language, url: pageFor(language) }))
    .filter((o): o is { language: LanguageSite; url: string } => o.url !== null)
    .map(({ language, url }) => ({
      language: language.meta.language,
      name: language.meta.language_name,
      url,
      current: language.meta.language === current,
    }));
  return options.length > 1 ? options : [];
}
