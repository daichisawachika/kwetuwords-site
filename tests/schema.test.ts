import { describe, expect, it } from 'vitest';
import {
  curriculumFileSchema,
  curriculumTranslationSchema,
  languageMetaSchema,
  topicsFileSchema,
  unitContentSchema,
  wordsFileSchema,
} from '../src/lib/schema';
import { parseCurriculumYaml } from '../src/lib/yaml';
import { curriculumFile, meta, sentence, topicsFile, translation, unitContent, wordsFile } from './fixtures';

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe('content/<c>/<l>/meta.json', () => {
  it('accepts the language info', () => expect(ok(languageMetaSchema, meta())).toBe(true));
  it('rejects a wrong country code', () => expect(ok(languageMetaSchema, { ...meta(), country: 'ZA' })).toBe(false));
  it('rejects unknown keys', () => expect(ok(languageMetaSchema, { ...meta(), flag: 'x' })).toBe(false));
});

describe('curriculum/topics/<subject>.yaml', () => {
  it('accepts the fixture', () => expect(ok(topicsFileSchema, topicsFile())).toBe(true));
  it('rejects a check other than auto or none', () => {
    const file: any = topicsFile();
    file.topics[0].skills[0].check = 'manual';
    expect(ok(topicsFileSchema, file)).toBe(false);
  });
  it('rejects an id that is not lowercase words joined by "-"', () => {
    const file: any = topicsFile();
    file.topics[0].id = 'Place_Value';
    expect(ok(topicsFileSchema, file)).toBe(false);
  });
  it('rejects unknown keys', () => {
    const file: any = topicsFile();
    file.topics[0].colour = 'red';
    expect(ok(topicsFileSchema, file)).toBe(false);
  });
  it('needs the subject name', () => {
    const file: any = topicsFile();
    delete file.title;
    expect(ok(topicsFileSchema, file)).toBe(false);
  });
});

describe('curriculum/<country>/<subject>.yaml', () => {
  it('accepts the fixture', () => expect(ok(curriculumFileSchema, curriculumFile())).toBe(true));
  it('rejects a skill id without its topic', () => {
    const file: any = curriculumFile();
    file.units[0].skills = ['count-objects'];
    expect(ok(curriculumFileSchema, file)).toBe(false);
  });
  it('rejects a unit without goals', () => {
    const file: any = curriculumFile();
    file.units[0].goals = [];
    expect(ok(curriculumFileSchema, file)).toBe(false);
  });
  it('rejects a plan kind other than revision or assessment', () => {
    const file: any = curriculumFile();
    file.plan[0].items[2] = { kind: 'holiday', time: 1 };
    expect(ok(curriculumFileSchema, file)).toBe(false);
  });
  it('rejects a plan item with both units and kind', () => {
    const file: any = curriculumFile();
    file.plan[0].items[2] = { kind: 'revision', units: ['counting'], time: 1 };
    expect(ok(curriculumFileSchema, file)).toBe(false);
  });
  it('rejects unknown keys at the top', () => {
    expect(ok(curriculumFileSchema, { ...curriculumFile(), colour: 'blue' })).toBe(false);
  });
});

describe('content/<c>/<l>/<subject>/grade<N>/<topic>.json', () => {
  it('accepts the fixture', () => expect(ok(unitContentSchema, unitContent())).toBe(true));
  it('takes 1 to 3 sentences in a text block', () => {
    const unit: any = unitContent();
    unit.lessons[0].blocks[0].sentences = [1, 2, 3, 4].map((n) => sentence(`s${n}`, 'Short.'));
    expect(ok(unitContentSchema, unit)).toBe(false);
    unit.lessons[0].blocks[0].sentences = [];
    expect(ok(unitContentSchema, unit)).toBe(false);
  });
  it('takes 2 or 3 questions in a try block', () => {
    const unit: any = unitContent();
    unit.lessons[0].blocks[2].count = 5;
    expect(ok(unitContentSchema, unit)).toBe(false);
  });
  it('rejects an unknown block type', () => {
    const unit: any = unitContent();
    unit.lessons[0].blocks.push({ type: 'video', src: 'x' });
    expect(ok(unitContentSchema, unit)).toBe(false);
  });
  it('rejects a title or goals in the unit file (they live in curriculum.json)', () => {
    expect(ok(unitContentSchema, { ...unitContent(), title: sentence('t', 'Fractions') })).toBe(false);
  });
  it('rejects a source that is not https', () => {
    const unit: any = unitContent();
    unit.sources = [{ id: 'a', title: 'A', url: 'http://example.org/' }];
    expect(ok(unitContentSchema, unit)).toBe(false);
  });
  it('rejects a sentence status only terms may have', () => {
    const unit: any = unitContent();
    unit.lessons[0].heading.status = 'attested';
    expect(ok(unitContentSchema, unit)).toBe(false);
  });
});

describe('words.json and curriculum.json', () => {
  it('accepts the fixtures', () => {
    expect(ok(wordsFileSchema, wordsFile())).toBe(true);
    expect(ok(curriculumTranslationSchema, translation())).toBe(true);
  });
  it('rejects a unit key that is not "<grade>/<topic>"', () => {
    const file: any = translation();
    file.units['grade2-fractions'] = file.units['2/fractions'];
    expect(ok(curriculumTranslationSchema, file)).toBe(false);
  });
});

describe('parseCurriculumYaml', () => {
  it('reads YAML', () => {
    expect(parseCurriculumYaml('grades: [1, 2]\n')).toEqual({ data: { grades: [1, 2] }, problems: [] });
  });
  it('reports a text cut at a comma, and where', () => {
    const { problems } = parseCurriculumYaml('models:\n  - {id: chance, title: Coin, die or spinner}\n');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^models\[0\] "chance": "die or spinner" has no value \(title read as "Coin"\)/);
  });
  it('reports any other empty value, also inside params', () => {
    const { problems } = parseCurriculumYaml('title:\nunits:\n  - {topic: place-value, params: {digits: }}\n');
    expect(problems).toEqual([
      expect.stringMatching(/^top level: "title" has no value\./),
      expect.stringMatching(/^units\[0\]\.params: "digits" has no value\./),
    ]);
  });
  it('keeps a quoted text whole', () => {
    expect(parseCurriculumYaml('m: {title: "Coin, die or spinner"}\n')).toEqual({ data: { m: { title: 'Coin, die or spinner' } }, problems: [] });
  });
});
