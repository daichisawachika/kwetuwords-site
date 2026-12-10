// The real curriculum files in curriculum/, read the same way the build reads them.
// M2 done-when (docs/SPEC.md 13): all 134 units on the 6 grade maps, and term times as in CAPS.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSite } from '../src/lib/catalog';
import { checkCurriculum, indexTopics } from '../src/lib/checks';
import { curriculumFileSchema, topicsFileSchema } from '../src/lib/schema';
import { parseCurriculumYaml } from '../src/lib/yaml';
import { meta } from './fixtures';

const read = (file: string) => parseCurriculumYaml(readFileSync(new URL(`../curriculum/${file}`, import.meta.url), 'utf8'));
const topicsYaml = read('topics/maths.yaml');
const curriculumYaml = read('za/maths.yaml');
const topics = topicsFileSchema.parse(topicsYaml.data);
const cur = curriculumFileSchema.parse(curriculumYaml.data);

const site = buildSite({
  languages: [{ id: 'za/xh/meta', data: meta() }],
  topics: [{ id: 'maths', data: topics }],
  curricula: [{ id: 'za/maths', data: cur }],
  units: [],
  words: [],
  translations: [],
  generators: new Set(),
});
const grades = site.countries[0]!.languages[0]!.subjects[0]!.grades;

describe('curriculum/topics/maths.yaml and curriculum/za/maths.yaml', () => {
  it('match the formats and pass every check', () => {
    const { index, errors } = indexTopics(topics, 'curriculum/topics/maths.yaml');
    expect(errors).toEqual([]);
    expect(checkCurriculum(cur, index, 'curriculum/za/maths.yaml')).toEqual([]);
    expect(site.errors).toEqual([]);
  });

  it('have 134 units in grades 1 to 6', () => {
    expect(cur.grades).toEqual([1, 2, 3, 4, 5, 6]);
    expect(cur.units).toHaveLength(134);
    const perGrade = cur.grades.map((g) => cur.units.filter((u) => u.grade === g).length);
    expect(perGrade).toEqual([20, 21, 22, 22, 23, 26]);
  });

  it('put every unit on its grade map, once by strand and at least once by term', () => {
    expect(grades.map((g) => g.url)).toEqual([1, 2, 3, 4, 5, 6].map((g) => `/za/xh/maths/grade${g}/`));
    let shown = 0;
    for (const grade of grades) {
      const expected = cur.units.filter((u) => u.grade === grade.grade).map((u) => `${u.grade}/${u.topic}`).sort();
      const byStrand = grade.strands.flatMap((s) => s.units.map((u) => u.key)).sort();
      expect(byStrand).toEqual(expected);
      const byTerm = new Set(
        grade.terms.flatMap((t) => t.rows.flatMap((r) => (r.kind === 'unit' ? [r.unit.key] : r.kind === 'group' ? r.units.map((u) => u.key) : []))),
      );
      expect([...byTerm].sort()).toEqual(expected);
      shown += byStrand.length;
    }
    expect(shown).toBe(134);
  });

  it('fill each term with 40 lessons in grades 1-3 and 60 hours in grades 4-6', () => {
    for (const grade of grades) {
      const [unit, perTerm] = grade.grade <= 3 ? ['lessons', 40] : ['hours', 60];
      expect(grade.timeUnit).toBe(unit);
      expect(grade.terms.map((t) => t.term)).toEqual([1, 2, 3, 4]);
      for (const term of grade.terms) {
        expect(term.rows.reduce((sum, row) => sum + row.time, 0), `grade ${grade.grade} term ${term.term}`).toBe(perTerm);
        expect(term.total).toBe(perTerm);
      }
    }
  });

  it('show the shared number time in grades 1-3 as one "Number topics" row', () => {
    for (const grade of grades.filter((g) => g.grade <= 3)) {
      for (const term of grade.terms) {
        const groups = term.rows.filter((r) => r.kind === 'group');
        expect(groups.map((g) => g.kind === 'group' && g.label), `grade ${grade.grade} term ${term.term}`).toEqual(['Number topics']);
      }
    }
  });

  it('have no empty values', () => {
    expect(topicsYaml.problems).toEqual([]);
    expect(curriculumYaml.problems).toEqual([]);
  });

  it('read titles with commas whole', () => {
    expect(topics.title).toBe('Maths');
    expect(topics.models.find((m) => m.id === 'chance')?.title).toBe('Coin, die or spinner');
    const skill = (topic: string, id: string) => topics.topics.find((t) => t.id === topic)?.skills.find((s) => s.id === id)?.title;
    expect(skill('counting', 'estimate')).toBe('Estimate how many, then count');
    expect(skill('add-subtract', 'multi-step')).toBe('Several operations, with or without brackets');
  });
});
