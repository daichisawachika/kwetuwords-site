import { describe, expect, it } from 'vitest';
import { buildCatalog, languageUrl, localText, parseUnitId, unitUrl } from '../src/lib/catalog';
import type { Entry } from '../src/lib/catalog';
import type { LanguageMeta, Unit } from '../src/lib/schema';

const lang = (country: string, country_name: string, language: string, language_name: string): Entry<LanguageMeta> => ({
  id: `${country}/${language}/meta`,
  data: { country, country_name, language, language_name },
});

const unit = (id: string, grade: number, titleEn: string, status: 'draft' | 'published' = 'draft'): Entry<Unit> => ({
  id,
  data: {
    status,
    subject: 'mathematics',
    grade,
    title: { id: 'title', en: titleEn, local: `local ${titleEn}`, status: 'ai_written' },
    lessons: [],
    practice: [],
    glossary: [],
    sources: [],
  },
});

describe('URLs', () => {
  it('builds language and unit urls', () => {
    expect(languageUrl('za', 'xh')).toBe('/za/xh/');
    expect(unitUrl('za', 'xh', 6, 'fractions')).toBe('/za/xh/grade6/fractions/');
  });

  it('parses unit ids', () => {
    expect(parseUnitId('za/xh/grade6/fractions')).toEqual({
      country: 'za',
      language: 'xh',
      grade: 6,
      slug: 'fractions',
    });
  });

  it('rejects unit files stored in the wrong place', () => {
    expect(() => parseUnitId('za/xh/fractions')).toThrow(/must be at content/);
    expect(() => parseUnitId('za/xh/year6/fractions')).toThrow(/must be at content/);
    expect(() => parseUnitId('za/xh/grade6/deep/fractions')).toThrow(/must be at content/);
  });
});

describe('buildCatalog', () => {
  it('lists countries and languages even when there are no units', () => {
    const catalog = buildCatalog([lang('za', 'South Africa', 'xh', 'isiXhosa')], []);
    expect(catalog).toHaveLength(1);
    expect(catalog[0]).toMatchObject({ country: 'za', country_name: 'South Africa' });
    expect(catalog[0]!.languages[0]).toMatchObject({ url: '/za/xh/', unitCount: 0, grades: [] });
  });

  it('groups units by grade, in grade order, and sorts everything', () => {
    const catalog = buildCatalog(
      [
        lang('za', 'South Africa', 'zu', 'isiZulu'),
        lang('ke', 'Kenya', 'sw', 'Kiswahili'),
        lang('za', 'South Africa', 'xh', 'isiXhosa'),
      ],
      [
        unit('za/xh/grade6/fractions', 6, 'Fractions'),
        unit('za/xh/grade4/shapes', 4, 'Shapes'),
        unit('za/xh/grade6/decimals', 6, 'Decimals'),
        unit('za/zu/grade6/fractions', 6, 'Fractions'),
      ],
    );
    expect(catalog.map((c) => c.country_name)).toEqual(['Kenya', 'South Africa']);
    const za = catalog[1]!;
    expect(za.languages.map((l) => l.meta.language_name)).toEqual(['isiXhosa', 'isiZulu']);
    const xh = za.languages[0]!;
    expect(xh.unitCount).toBe(3);
    expect(xh.grades.map((g) => g.grade)).toEqual([4, 6]);
    expect(xh.grades[1]!.units.map((u) => u.title.en)).toEqual(['Decimals', 'Fractions']);
    expect(xh.grades[1]!.units[1]!.url).toBe('/za/xh/grade6/fractions/');
    expect(za.languages[1]!.unitCount).toBe(1);
  });

  it('fails when a meta.json does not match its folder', () => {
    const wrong: Entry<LanguageMeta> = { id: 'za/zu/meta', data: lang('za', 'South Africa', 'xh', 'isiXhosa').data };
    expect(() => buildCatalog([wrong], [])).toThrow(/must be stored at content\/za\/xh\/meta\.json/);
  });

  it('fails when one country has two different names', () => {
    expect(() =>
      buildCatalog([lang('za', 'South Africa', 'xh', 'isiXhosa'), lang('za', 'South africa', 'zu', 'isiZulu')], []),
    ).toThrow(/two names/);
  });

  it('fails when a unit has no language', () => {
    expect(() => buildCatalog([lang('za', 'South Africa', 'xh', 'isiXhosa')], [unit('za/zu/grade6/fractions', 6, 'F')])).toThrow(
      /add content\/za\/zu\/meta\.json/,
    );
  });

  it('fails when the grade in the file differs from its folder', () => {
    expect(() =>
      buildCatalog([lang('za', 'South Africa', 'xh', 'isiXhosa')], [unit('za/xh/grade5/fractions', 6, 'F')]),
    ).toThrow(/grade 6 but is stored in "grade5"/);
  });
});

describe('localText', () => {
  const aiWritten = { local: 'ai text', status: 'ai_written' } as const;
  const verified = { local: 'checked text', status: 'verified' } as const;

  it('shows everything in a draft unit', () => {
    expect(localText('draft', aiWritten)).toBe('ai text');
    expect(localText('draft', verified)).toBe('checked text');
  });

  it('shows only verified text in a published unit, otherwise falls back to English (null)', () => {
    expect(localText('published', verified)).toBe('checked text');
    expect(localText('published', aiWritten)).toBeNull();
  });
});
