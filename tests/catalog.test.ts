// What the pages are built from: buildSite() on small data.
import { describe, expect, it } from 'vitest';
import {
  buildSite,
  formatTime,
  gradeUrl,
  languageSwitch,
  languageUrl,
  localText,
  readyLabel,
  subjectUrl,
  unitUrl,
  wordsUrl,
  type SiteInput,
} from '../src/lib/catalog';
import { curriculumFile, meta, topicsFile, translation, unitContent, wordsFile } from './fixtures';

const input = (change?: (i: SiteInput) => void): SiteInput => {
  const i: SiteInput = {
    languages: [
      { id: 'za/zu/meta', data: meta('zu', 'isiZulu') },
      { id: 'za/xh/meta', data: meta('xh', 'isiXhosa') },
    ],
    topics: [{ id: 'maths', data: topicsFile() }],
    curricula: [{ id: 'za/maths', data: curriculumFile() }],
    units: [{ id: 'za/xh/maths/grade2/fractions', data: unitContent('draft') }],
    words: [{ id: 'za/xh/maths/words', data: wordsFile() }],
    translations: [{ id: 'za/xh/maths/curriculum', data: translation() }],
    generators: new Set(['fractions.name', 'fractions.compare']),
  };
  change?.(i);
  return i;
};

const site = (change?: (i: SiteInput) => void) => {
  const result = buildSite(input(change));
  const country = result.countries[0]!;
  const lang = (code: string) => country.languages.find((l) => l.meta.language === code)!;
  const maths = (code: string) => lang(code).subjects[0]!;
  const grade = (code: string, n: number) => maths(code).grades.find((g) => g.grade === n)!;
  const card = (code: string, key: string) =>
    maths(code).grades.flatMap((g) => g.strands.flatMap((s) => s.units)).find((c) => c.key === key)!;
  return { result, country, lang, maths, grade, card };
};

describe('URLs', () => {
  it('puts the subject after the language', () => {
    expect(languageUrl('za', 'xh')).toBe('/za/xh/');
    expect(subjectUrl('za', 'xh', 'maths')).toBe('/za/xh/maths/');
    expect(gradeUrl('za', 'xh', 'maths', 6)).toBe('/za/xh/maths/grade6/');
    expect(unitUrl('za', 'xh', 'maths', 6, 'fractions')).toBe('/za/xh/maths/grade6/fractions/');
    expect(wordsUrl('za', 'xh', 'maths')).toBe('/za/xh/maths/words/');
  });
});

describe('buildSite', () => {
  it('builds the fixture without errors', () => {
    expect(site().result.errors).toEqual([]);
  });

  it('lists languages by name and gives every language every subject of its country', () => {
    const { country, maths } = site();
    expect(country.country_name).toBe('South Africa');
    expect(country.languages.map((l) => l.meta.language_name)).toEqual(['isiXhosa', 'isiZulu']);
    expect(maths('xh').title).toBe('Maths');
    expect(maths('zu').grades.map((g) => g.grade)).toEqual([1, 2]);
  });

  it('takes the subject name from the topics file', () => {
    const { maths } = site((i) => (i.topics[0]!.data.title = 'Mathematics'));
    expect(maths('xh').title).toBe('Mathematics');
  });

  it('counts units, published and drafts', () => {
    const { lang, grade } = site();
    expect(lang('xh').counts).toEqual({ units: 5, published: 0, draft: 1 });
    expect(lang('zu').counts).toEqual({ units: 5, published: 0, draft: 0 });
    expect(grade('xh', 1).counts).toEqual({ units: 3, published: 0, draft: 0 });
    expect(readyLabel(lang('xh').counts)).toBe('0 of 5 units ready · 1 draft');
    expect(readyLabel({ units: 0, published: 0, draft: 0 })).toBe('No units yet');
  });

  it('groups a grade by strand in the order of the topics file', () => {
    const g1 = site().grade('xh', 1);
    expect(g1.label).toBe('Grade 1');
    expect(g1.strands.map((s) => s.id)).toEqual(['number', 'geometry']);
    expect(g1.strands[0]!.units.map((u) => u.key)).toEqual(['1/counting', '1/place-value']);
    expect(g1.strands[0]!.title).toEqual({ en: 'Numbers and operations', local: 'Numbers and operations (xh)', status: 'ai_written' });
    expect(g1.strands[1]!.title.local).toBeNull();
  });

  it('gives each unit card its title, status, terms and page', () => {
    const { card, grade } = site();
    const xh = card('xh', '2/fractions');
    expect(xh.title).toEqual({ en: 'Common fractions', local: 'Common fractions (xh)', status: 'ai_written' });
    expect(xh.status).toBe('draft');
    expect(xh.url).toBe('/za/xh/maths/grade2/fractions/');
    expect(xh.terms).toEqual([1, 2]);
    expect(grade('xh', 2).termPrefix).toBe('T');

    const zu = card('zu', '2/fractions');
    expect(zu.status).toBe('none');
    expect(zu.url).toBeNull();
    expect(zu.title.local).toBeNull();

    // No title in the curriculum: the topic title.
    expect(card('xh', '1/shapes').title.en).toBe('2-D shapes');
  });

  it('lays out each term in plan order with its time', () => {
    const g1 = site().grade('xh', 1);
    expect(g1.timeUnit).toBe('lessons');
    expect(g1.terms.map((t) => [t.label, t.total])).toEqual([
      ['Term 1', 10],
      ['Term 2', 10],
    ]);
    const [numbers, shapes, assessment] = g1.terms[0]!.rows;
    expect(numbers).toMatchObject({ kind: 'group', label: 'Number topics', time: 7 });
    expect(numbers!.kind === 'group' && numbers.units.map((u) => u.key)).toEqual(['1/counting', '1/place-value']);
    expect(shapes).toMatchObject({ kind: 'unit', time: 2 });
    expect(assessment).toEqual({ kind: 'assessment', time: 1 });

    const g2 = site().grade('xh', 2);
    expect(g2.timeUnit).toBe('hours');
    expect(g2.terms[0]!.rows[0]).toMatchObject({ kind: 'unit', time: 2, focus: 'Count in 2s' });
  });

  it('names a shared item by its units when it has a focus', () => {
    const { grade } = site((i) => {
      i.curricula[0]!.data.plan[0]!.items[0] = { units: ['counting', 'place-value'], time: 7, focus: 'To 20' };
    });
    expect(grade('xh', 1).terms[0]!.rows[0]).toMatchObject({ kind: 'group', label: 'Counting and Place value', focus: 'To 20' });
  });

  it('sorts the glossary by the English term', () => {
    const { maths } = site();
    expect(maths('xh').words.map((w) => w.term.en)).toEqual(['equivalent fractions', 'fraction', 'numerator']);
    expect(maths('zu').words).toEqual([]);
  });

  it('warns, without stopping, about missing translations and glossary words', () => {
    const { result } = site();
    const warnings = result.warnings.join('\n');
    expect(warnings).toMatch(/content\/za\/zu\/maths\/curriculum.json is missing: all 5 unit titles/);
    expect(warnings).toMatch(/content\/za\/xh\/maths\/curriculum.json: 4 of 5 units have no translation/);
    expect(warnings).toMatch(/content\/za\/zu\/maths\/words.json is missing: the glossary is empty \(6 words in the curriculum\)/);
    expect(warnings).toMatch(/content\/za\/xh\/maths\/words.json: 4 of 6 curriculum words are not in the glossary/);
    expect(warnings).not.toMatch(/uses words not in the glossary/);
    expect(result.errors).toEqual([]);
  });

  it('warns about a unit page whose words are not in the glossary', () => {
    const { result } = site((i) => {
      i.words[0]!.data.terms = i.words[0]!.data.terms.filter((t) => t.id !== 'fraction');
    });
    expect(result.warnings.join('\n')).toMatch(/unit 2\/fractions uses words not in the glossary: fraction$/m);
    expect(result.errors).toEqual([]);
  });

  it('shows only verified text in a published unit', () => {
    const { card } = site((i) => {
      const unit = unitContent('published');
      for (const lesson of unit.lessons) {
        lesson.heading.status = 'verified';
        for (const block of lesson.blocks) {
          if (block.type === 'text') block.sentences.forEach((s) => (s.status = 'verified'));
          if (block.type === 'model') block.alt.status = 'verified';
        }
      }
      i.units[0]!.data = unit;
      // The title is verified, the goals are not: that stops the build.
      i.translations[0]!.data.units['2/fractions']!.title.status = 'verified';
    });
    expect(card('xh', '2/fractions').title.local).toBe('Common fractions (xh)');
    expect(localText('published', { local: 'x', status: 'ai_written' })).toBeNull();
    expect(localText('published', { local: 'x', status: 'verified' })).toBe('x');
    expect(localText('draft', { local: 'x', status: 'ai_written' })).toBe('x');
    expect(localText('none', { local: 'x', status: 'ai_written' })).toBe('x');
  });

  it('shows English when the translation is out of date', () => {
    const { card, result } = site((i) => {
      i.translations[0]!.data.units['2/fractions']!.title.en = 'Fractions';
    });
    expect(card('xh', '2/fractions').title).toEqual({ en: 'Common fractions', local: null, status: null });
    expect(result.errors).toEqual([]);
    expect(result.warnings.join('\n')).toMatch(/title out of date/);
  });

  const broken: [string, (i: SiteInput) => void, RegExp][] = [
    ['a unit file for a unit not in the curriculum', (i) => i.units.push({ id: 'za/xh/maths/grade1/fractions', data: unitContent() }), /there is no unit "fractions" in grade 1/],
    ['a unit file in the wrong folder', (i) => i.units.push({ id: 'za/xh/maths/year2/fractions', data: unitContent() }), /a unit must be at content/],
    ['a unit file for a subject with no curriculum', (i) => i.units.push({ id: 'za/xh/science/grade2/fractions', data: unitContent() }), /there is no curriculum\/za\/science.yaml/],
    ['a unit file for a language with no meta.json', (i) => i.units.push({ id: 'za/st/maths/grade2/fractions', data: unitContent() }), /there is no content\/za\/st\/meta.json/],
    ['a meta.json in the wrong folder', (i) => (i.languages[0]!.id = 'za/zulu/meta'), /it must be stored at content\/za\/zu\/meta.json/],
    ['a curriculum in the wrong file', (i) => (i.curricula[0]!.id = 'ke/maths'), /it must be stored at curriculum\/za\/maths.yaml/],
    ['a topics file in the wrong file', (i) => (i.topics[0]!.id = 'math'), /subject "maths" must match the file name "math"/],
    ['a published unit with unchecked text', (i) => (i.units[0]!.data = unitContent('published')), /unit is "published" but/],
    ['a practised skill with no generator', (i) => (i.generators = new Set()), /has no question generator/],
    ['a broken glossary', (i) => (i.words[0]!.data.terms[0]!.id = 'Numerator'), /id must be "numerator"/],
    ['a translation of an unknown unit', (i) => (i.translations[0]!.data.units['6/algebra'] = i.translations[0]!.data.units['2/fractions']!), /"6\/algebra" is not a unit/],
    ['a broken curriculum', (i) => (i.curricula[0]!.data.plan[0]!.items[0]!.time = 6), /times add up to 9 lessons, but a term has 10/],
  ];
  it.each(broken)('reports %s as an error', (_name, change, expected) => {
    expect(site(change).result.errors.join('\n')).toMatch(expected);
  });
});

describe('language switch', () => {
  it('offers the same page in each language of the country that has it', () => {
    const { country } = site();
    const options = languageSwitch(country, 'xh', (l) => l.subjects[0]!.grades[1]!.url);
    expect(options).toEqual([
      { language: 'xh', name: 'isiXhosa', url: '/za/xh/maths/grade2/', current: true },
      { language: 'zu', name: 'isiZulu', url: '/za/zu/maths/grade2/', current: false },
    ]);
  });
  it('offers nothing when only one language has the page', () => {
    const { country } = site();
    expect(languageSwitch(country, 'xh', (l) => (l.meta.language === 'xh' ? '/za/xh/maths/grade2/fractions/' : null))).toEqual([]);
  });
});

describe('formatTime', () => {
  it('uses the singular for 1', () => {
    expect(formatTime(1, 'hours')).toBe('1 hour');
    expect(formatTime(22, 'lessons')).toBe('22 lessons');
  });
});
