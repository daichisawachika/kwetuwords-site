// The build-stopping checks of docs/SPEC.md 10.10, each tried on data broken on purpose.
import { describe, expect, it } from 'vitest';
import {
  allowedParams,
  checkCurriculum,
  checkTranslation,
  checkUnitContent,
  checkWords,
  indexTopics,
  termId,
  termsByUnit,
  unexpectedContentFiles,
} from '../src/lib/checks';
import type { CurriculumFile, CurriculumUnit, TopicsFile, UnitContent } from '../src/lib/schema';
import { curriculumFile, sentence, topicsFile, translation, unitContent, wordsFile } from './fixtures';

const topicErrors = (file: TopicsFile) => indexTopics(file, 'topics.yaml').errors;
const curriculumErrors = (cur: CurriculumFile, topics = topicsFile()) =>
  checkCurriculum(cur, indexTopics(topics, 'topics.yaml').index, 'za.yaml');

describe('topics file', () => {
  it('has no problems in the fixture', () => expect(topicErrors(topicsFile())).toEqual([]));

  const broken: [string, (t: TopicsFile) => void, RegExp][] = [
    ['an unknown strand', (t) => (t.topics[0]!.strand = 'algebra'), /topic "counting": unknown strand "algebra"/],
    ['an unknown model', (t) => t.topics[0]!.models.push('abacus'), /topic "counting": unknown model "abacus"/],
    ['an unknown "after" topic', (t) => (t.topics[2]!.after = ['division']), /"after" names unknown topic "division"/],
    ['a topic listed twice', (t) => t.topics.push({ ...t.topics[0]! }), /topic "counting" is listed twice/],
    ['a skill listed twice', (t) => t.topics[0]!.skills.push({ ...t.topics[0]!.skills[0]! }), /skill "count-objects" is listed twice/],
    ['a model listed twice', (t) => t.models.push({ id: 'counters', title: 'Again' }), /model "counters" is listed twice/],
  ];
  it.each(broken)('finds %s', (_name, mutate, expected) => {
    const file = topicsFile();
    mutate(file);
    expect(topicErrors(file).join('\n')).toMatch(expected);
  });

  it('allows the params of every topic whose skills a unit uses', () => {
    const { index } = indexTopics(topicsFile(), 'topics.yaml');
    const unit = { topic: 'fractions', skills: ['fractions.name', 'counting.count-objects'] };
    expect([...allowedParams(index, unit)].sort()).toEqual(['denominators', 'max']);
  });
});

describe('curriculum file', () => {
  it('has no problems in the fixture', () => expect(curriculumErrors(curriculumFile())).toEqual([]));

  const unit = (cur: CurriculumFile, key: string) => cur.units.find((u) => `${u.grade}/${u.topic}` === key) as CurriculumUnit;
  const broken: [string, (c: CurriculumFile) => void, RegExp][] = [
    ['an unknown topic', (c) => (unit(c, '1/shapes').topic = 'shapez'), /unit 1\/shapez: unknown topic "shapez"/],
    ['an unknown skill', (c) => unit(c, '1/counting').skills.push('counting.juggle'), /unknown skill "counting.juggle"/],
    ['a param the topic does not have', (c) => (unit(c, '1/shapes').params = { sides: 4 }), /unit 1\/shapes: param "sides" cannot be used here/],
    ['a unit listed twice', (c) => c.units.push({ ...unit(c, '1/shapes') }), /unit 1\/shapes: listed twice/],
    ['a unit in a grade not in "grades"', (c) => c.units.push({ ...unit(c, '1/shapes'), grade: 3 }), /grade 3 is not in "grades"/],
    ['a skill listed twice in a unit', (c) => unit(c, '1/shapes').skills.push('shapes.name'), /skill "shapes.name" is listed twice/],
    ['an unknown source', (c) => (unit(c, '1/shapes').ref = { source: 'caps-sp', topics: ['1'], pages: [1] }), /ref.source "caps-sp" is not in "sources"/],
    ['a unit that is not in the plan', (c) => c.units.push({ ...unit(c, '1/counting'), topic: 'fractions', title: 'Halves', skills: ['fractions.name'], params: {} }), /unit 1\/fractions: not taught in any term/],
    ['a plan that names an unknown unit', (c) => (c.plan[1]!.items[0] = { units: ['counting', 'fractions'], time: 8 }), /plan grade 1 term 2: names unit "fractions", which is not a grade 1 unit/],
    ['term times that do not add up', (c) => (c.plan[1]!.items[1]!.time = 3), /plan grade 1 term 2: times add up to 11 lessons, but a term has 10/],
    ['a missing term', (c) => c.plan.splice(3, 1), /plan: grade 2 term 2 is missing/],
    ['a term listed twice', (c) => c.plan.push(structuredClone(c.plan[0]!)), /plan grade 1 term 1: listed twice/],
    ['a term past the last one', (c) => c.plan.push({ grade: 2, term: 3, items: [{ kind: 'revision', time: 6 }] }), /there are only 2 terms/],
    ['term params for a unit not in the item', (c) => (c.plan[2]!.items[1] = { units: ['fractions'], time: 4, params: { counting: { max: 5 } } }), /params for "counting", which is not in this item's units/],
    ['a term param the unit cannot use', (c) => (c.plan[2]!.items[1] = { units: ['fractions'], time: 4, params: { fractions: { sides: 3 } } }), /param "sides" cannot be used for "fractions"/],
    ['term skills that are not the unit\'s', (c) => (c.plan[3]!.items[0] = { units: ['fractions'], time: 5, skills: { fractions: ['shapes.name'] } }), /skill "shapes.name" is not a skill of unit "fractions"/],
    ['a grade with no time entry', (c) => (c.time = [c.time[0]!]), /grade 2 has no "time" entry/],
    ['a grade in two time entries', (c) => c.time.push({ grades: [1], unit: 'hours', per_term: 10 }), /grade 1 appears in more than one "time" entry/],
    ['a subject that is not the topics file\'s', (c) => (c.subject = 'science'), /subject "science" does not match/],
  ];
  it.each(broken)('finds %s', (_name, mutate, expected) => {
    const cur = curriculumFile();
    mutate(cur);
    expect(curriculumErrors(cur).join('\n')).toMatch(expected);
  });

  it('lists the terms each unit is taught in', () => {
    const terms = termsByUnit(curriculumFile());
    expect(terms.get('1/counting')).toEqual([1, 2]);
    expect(terms.get('2/fractions')).toEqual([1, 2]);
    expect(terms.get('1/shapes')).toEqual([1]);
  });
});

describe('unit description', () => {
  const { index } = indexTopics(topicsFile(), 'topics.yaml');
  const curUnit = curriculumFile().units.find((u) => u.grade === 2 && u.topic === 'fractions')!;
  const check = (unit: UnitContent, generators = new Set(['fractions.name', 'fractions.compare'])) =>
    checkUnitContent({ where: 'fractions.json', unit, curUnit, index, generators }).join('\n');

  it('has no problems in the fixture', () => expect(check(unitContent())).toBe(''));

  const broken: [string, (u: UnitContent) => void, RegExp][] = [
    ['a lesson skill that is not the unit\'s', (u) => (u.lessons[0]!.skill = 'shapes.name'), /lessons\[0\]: skill "shapes.name" is not a skill of this unit/],
    ['a try skill that is not the unit\'s', (u) => (u.lessons[0]!.blocks[2] = { type: 'try', skill: 'shapes.name', count: 2 }), /skill "shapes.name" is not a skill of this unit/],
    ['practice with a check: none skill', (u) => (u.practice = ['counting.estimate']), /skill "counting.estimate" has check: none/],
    ['practice with an unknown skill', (u) => (u.practice = ['fractions.juggle']), /unknown skill "fractions.juggle"/],
    ['an unknown model', (u) => (u.lessons[0]!.blocks[1] = { type: 'model', model: 'abacus', props: {}, alt: sentence('a', 'An abacus.') }), /unknown model "abacus"/],
    ['a sentence id used twice', (u) => (u.lessons[0]!.blocks[0] = { type: 'text', sentences: [sentence('equal-parts.h', 'Again.')] }), /sentence id "equal-parts.h" is already used/],
    ['a lesson id used twice', (u) => u.lessons.push(structuredClone(u.lessons[0]!)), /lesson id "equal-parts" is used twice/],
  ];
  it.each(broken)('finds %s', (_name, mutate, expected) => {
    const unit = unitContent();
    mutate(unit);
    expect(check(unit)).toMatch(expected);
  });

  it('finds a practised skill without a question generator', () => {
    expect(check(unitContent(), new Set())).toMatch(/skill "fractions.name" has no question generator \(src\/practice\/fractions\/name.ts\)/);
  });

  it('needs a generator for every check: auto skill of the unit when "practice" is not given', () => {
    const unit = unitContent();
    delete unit.practice;
    expect(check(unit)).toMatch(/practice \(not given, so every check: auto skill\): skill "counting.count-objects" has no question generator/);
    expect(check(unit, new Set(['fractions.name', 'fractions.compare', 'counting.count-objects']))).toBe('');
  });

  it('stops a published unit with text that is not verified', () => {
    expect(check(unitContent('published'))).toMatch(/unit is "published" but "equal-parts.h" is "ai_written"/);
  });

  it('accepts a published unit when every sentence is verified', () => {
    const unit = unitContent('published');
    const verify = (s: { status: string }) => (s.status = 'verified');
    for (const lesson of unit.lessons) {
      verify(lesson.heading);
      for (const block of lesson.blocks) {
        if (block.type === 'text') block.sentences.forEach(verify);
        if (block.type === 'model') verify(block.alt);
      }
    }
    expect(check(unit)).toBe('');
  });
});

describe('glossary', () => {
  it('makes term ids from the English term', () => {
    expect(termId('equivalent fractions')).toBe('equivalent-fractions');
    expect(termId(' Mixed  Number ')).toBe('mixed-number');
  });
  it('has no problems in the fixture', () => expect(checkWords('words.json', wordsFile())).toEqual([]));
  it('finds a wrong term id, a term listed twice and an unknown source', () => {
    const file = wordsFile();
    file.terms[0]!.id = 'Numerator';
    file.terms.push({ ...file.terms[1]! });
    file.terms[2]!.source = 'atlas';
    const errors = checkWords('words.json', file).join('\n');
    expect(errors).toMatch(/terms\[0\]: id must be "numerator"/);
    expect(errors).toMatch(/term "equivalent-fractions" is listed twice/);
    expect(errors).toMatch(/terms\[2\]: unknown source "atlas"/);
  });
});

describe('curriculum translation', () => {
  const { index } = indexTopics(topicsFile(), 'topics.yaml');
  const run = (file = translation(), status?: 'draft' | 'published') =>
    checkTranslation({ where: 'curriculum.json', file, cur: curriculumFile(), index, statusOf: () => status });

  it('has no problems in the fixture', () => expect(run()).toEqual({ errors: [], warnings: [] }));

  it('stops on a unit or strand that does not exist', () => {
    const file = translation();
    file.units['3/fractions'] = file.units['2/fractions']!;
    file.strands['algebra'] = sentence('strand.algebra', 'Patterns');
    const { errors } = run(file);
    expect(errors.join('\n')).toMatch(/"3\/fractions" is not a unit of za\/maths/);
    expect(errors.join('\n')).toMatch(/unknown strand "algebra"/);
  });

  it('warns when the English changed and the unit is a draft', () => {
    const file = translation();
    file.units['2/fractions']!.title.en = 'Fractions';
    const result = run(file, 'draft');
    expect(result.errors).toEqual([]);
    expect(result.warnings.join('\n')).toMatch(/unit 2\/fractions: title out of date/);
  });

  it('stops when the English changed and the unit is published', () => {
    const file = translation();
    file.units['2/fractions']!.goals.pop();
    for (const s of [file.units['2/fractions']!.title, ...file.units['2/fractions']!.goals]) s.status = 'verified';
    expect(run(file, 'published').errors.join('\n')).toMatch(/unit 2\/fractions: goals out of date/);
  });

  it('stops when a published unit has a translation that is not verified', () => {
    expect(run(translation(), 'published').errors.join('\n')).toMatch(/unit 2\/fractions is published but "2\/fractions\/title" is "ai_written"/);
  });
});

describe('files in content/', () => {
  it('allows only the files some page reads', () => {
    expect(
      unexpectedContentFiles([
        'za/xh/meta.json',
        'za/xh/ui.json',
        'za/xh/data/number-words.json',
        'za/xh/maths/words.json',
        'za/xh/maths/prompts.json',
        'za/xh/maths/curriculum.json',
        'za/xh/maths/grade6/fractions.json',
        'za/xh/.DS_Store',
        'za/xh/grade6/fractions.json',
        'za/xh/maths/grade6/Fractions.json',
        'za/xh/maths/grade6/fractions.yaml',
        'za/xh/maths/notes.md',
      ]),
    ).toEqual(['za/xh/grade6/fractions.json', 'za/xh/maths/grade6/Fractions.json', 'za/xh/maths/grade6/fractions.yaml', 'za/xh/maths/notes.md']);
  });
});
