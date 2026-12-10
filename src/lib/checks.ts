// Cross-file checks that stop the build (docs/SPEC.md 10.10). Pure functions:
// each returns a list of problems; content.ts throws when there are any.
import type {
  CurriculumFile,
  CurriculumTranslation,
  CurriculumUnit,
  Sentence,
  Topic,
  TopicsFile,
  UnitContent,
  UnitStatus,
  WordsFile,
} from './schema';

/** Glossary term id: the English term in lowercase, spaces replaced by "-" (SPEC 5.2). */
export const termId = (en: string) => en.trim().toLowerCase().replace(/\s+/g, '-');

export interface SkillInfo {
  id: string;
  topic: string;
  title: string;
  check: 'auto' | 'none';
  data?: string;
}

export interface TopicIndex {
  subject: string;
  title: string;
  strands: Map<string, { id: string; title: string }>;
  models: Set<string>;
  topics: Map<string, Topic>;
  skills: Map<string, SkillInfo>;
}

function duplicates(ids: string[]) {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

/** Index curriculum/topics/<subject>.yaml and check it on its own. */
export function indexTopics(file: TopicsFile, where: string): { index: TopicIndex; errors: string[] } {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${where}: ${msg}`);
  for (const [kind, ids] of [
    ['strand', file.strands.map((s) => s.id)],
    ['model', file.models.map((m) => m.id)],
    ['topic', file.topics.map((t) => t.id)],
  ] as const) {
    for (const id of duplicates(ids)) err(`${kind} "${id}" is listed twice`);
  }

  const index: TopicIndex = {
    subject: file.subject,
    title: file.title,
    strands: new Map(file.strands.map((s) => [s.id, s])),
    models: new Set(file.models.map((m) => m.id)),
    topics: new Map(file.topics.map((t) => [t.id, t])),
    skills: new Map(),
  };

  for (const topic of file.topics) {
    if (!index.strands.has(topic.strand)) err(`topic "${topic.id}": unknown strand "${topic.strand}"`);
    for (const model of topic.models) {
      if (!index.models.has(model)) err(`topic "${topic.id}": unknown model "${model}" (not in "models")`);
    }
    for (const after of topic.after ?? []) {
      if (!index.topics.has(after)) err(`topic "${topic.id}": "after" names unknown topic "${after}"`);
    }
    for (const id of duplicates(topic.skills.map((s) => s.id))) err(`topic "${topic.id}": skill "${id}" is listed twice`);
    for (const skill of topic.skills) {
      const id = `${topic.id}.${skill.id}`;
      index.skills.set(id, { id, topic: topic.id, title: skill.title, check: skill.check, data: skill.data });
    }
  }
  return { index, errors };
}

/** Params a unit may set: its own topic's, plus those of every topic whose skills it includes. */
export function allowedParams(index: TopicIndex, unit: Pick<CurriculumUnit, 'topic' | 'skills'>) {
  const allowed = new Set<string>();
  for (const topicId of [unit.topic, ...unit.skills.map((s) => s.split('.')[0] as string)]) {
    for (const name of Object.keys(index.topics.get(topicId)?.params ?? {})) allowed.add(name);
  }
  return allowed;
}

export const unitKey = (grade: number, topic: string) => `${grade}/${topic}`;

/** The unit's title: its own title in this grade, or the topic title. */
export const unitTitle = (index: TopicIndex, unit: CurriculumUnit) =>
  unit.title ?? index.topics.get(unit.topic)?.title ?? unit.topic;

/** Check curriculum/<country>/<subject>.yaml against the topics file (SPEC 10.10, first list). */
export function checkCurriculum(cur: CurriculumFile, index: TopicIndex, where: string): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${where}: ${msg}`);

  if (cur.subject !== index.subject) err(`subject "${cur.subject}" does not match the topics file ("${index.subject}")`);
  for (const g of duplicates(cur.grades.map(String))) err(`grade ${g} is listed twice in "grades"`);
  for (const id of duplicates(cur.sources.map((s) => s.id))) err(`source "${id}" is listed twice`);

  const perTerm = new Map<number, { unit: string; per_term: number }>();
  for (const t of cur.time) {
    for (const g of t.grades) {
      if (perTerm.has(g)) err(`grade ${g} appears in more than one "time" entry`);
      perTerm.set(g, t);
    }
  }
  for (const g of cur.grades) if (!perTerm.has(g)) err(`grade ${g} has no "time" entry (lessons or hours per term)`);

  // Units
  const sourceIds = new Set(cur.sources.map((s) => s.id));
  const units = new Map<string, CurriculumUnit>();
  for (const unit of cur.units) {
    const key = unitKey(unit.grade, unit.topic);
    const at = `unit ${key}`;
    if (units.has(key)) err(`${at}: listed twice (one unit per topic and grade)`);
    units.set(key, unit);
    if (!cur.grades.includes(unit.grade)) err(`${at}: grade ${unit.grade} is not in "grades"`);
    if (!index.topics.has(unit.topic)) {
      err(`${at}: unknown topic "${unit.topic}"`);
      continue;
    }
    for (const skill of unit.skills) if (!index.skills.has(skill)) err(`${at}: unknown skill "${skill}"`);
    const allowed = allowedParams(index, unit);
    for (const name of Object.keys(unit.params ?? {})) {
      if (!allowed.has(name)) err(`${at}: param "${name}" cannot be used here`);
    }
    for (const id of duplicates(unit.skills)) err(`${at}: skill "${id}" is listed twice`);
    if (!sourceIds.has(unit.ref.source)) err(`${at}: ref.source "${unit.ref.source}" is not in "sources"`);
  }

  // Plan
  const planned = new Set<string>();
  const seenTerms = new Set<string>();
  for (const entry of cur.plan) {
    const at = `plan grade ${entry.grade} term ${entry.term}`;
    if (!cur.grades.includes(entry.grade)) err(`${at}: grade ${entry.grade} is not in "grades"`);
    if (entry.term > cur.period.count) err(`${at}: there are only ${cur.period.count} terms`);
    const termKey = `${entry.grade}/${entry.term}`;
    if (seenTerms.has(termKey)) err(`${at}: listed twice`);
    seenTerms.add(termKey);

    let total = 0;
    for (const item of entry.items) {
      total += item.time;
      if ('kind' in item) continue;
      for (const topic of item.units) {
        const unit = units.get(unitKey(entry.grade, topic));
        if (!unit) err(`${at}: names unit "${topic}", which is not a grade ${entry.grade} unit`);
        else planned.add(unitKey(entry.grade, topic));
      }
      for (const [topic, values] of Object.entries(item.params ?? {})) {
        if (!item.units.includes(topic)) {
          err(`${at}: params for "${topic}", which is not in this item's units`);
          continue;
        }
        const unit = units.get(unitKey(entry.grade, topic));
        if (!unit) continue;
        const allowed = allowedParams(index, unit);
        for (const name of Object.keys(values)) {
          if (!allowed.has(name)) err(`${at}: param "${name}" cannot be used for "${topic}"`);
        }
      }
      for (const [topic, skills] of Object.entries(item.skills ?? {})) {
        if (!item.units.includes(topic)) {
          err(`${at}: skills for "${topic}", which is not in this item's units`);
          continue;
        }
        const unit = units.get(unitKey(entry.grade, topic));
        for (const skill of skills) {
          if (unit && !unit.skills.includes(skill)) err(`${at}: skill "${skill}" is not a skill of unit "${topic}"`);
        }
      }
    }
    const expected = perTerm.get(entry.grade);
    if (expected && total !== expected.per_term) {
      err(`${at}: times add up to ${total} ${expected.unit}, but a term has ${expected.per_term}`);
    }
  }
  for (const g of cur.grades) {
    for (let t = 1; t <= cur.period.count; t++) {
      if (!seenTerms.has(`${g}/${t}`)) err(`plan: grade ${g} term ${t} is missing`);
    }
  }
  for (const key of units.keys()) if (!planned.has(key)) err(`unit ${key}: not taught in any term ("plan")`);
  return errors;
}

/** Terms in which each unit is taught, from the plan: "6/fractions" -> [1, 4]. */
export function termsByUnit(cur: CurriculumFile) {
  const terms = new Map<string, Set<number>>();
  for (const entry of cur.plan) {
    for (const item of entry.items) {
      if ('kind' in item) continue;
      for (const topic of item.units) {
        const key = unitKey(entry.grade, topic);
        if (!terms.has(key)) terms.set(key, new Set());
        terms.get(key)!.add(entry.term);
      }
    }
  }
  return new Map([...terms].map(([k, v]) => [k, [...v].sort((a, b) => a - b)]));
}

/** Every sentence of a unit file, with where it sits. */
function unitSentences(unit: UnitContent) {
  const out: { at: string; s: Sentence }[] = [];
  unit.lessons.forEach((lesson, i) => {
    out.push({ at: `lessons[${i}].heading`, s: lesson.heading });
    lesson.blocks.forEach((block, j) => {
      const at = `lessons[${i}].blocks[${j}]`;
      if (block.type === 'text') block.sentences.forEach((s, k) => out.push({ at: `${at}.sentences[${k}]`, s }));
      if (block.type === 'model') out.push({ at: `${at}.alt`, s: block.alt });
      if (block.type === 'steps') block.steps.forEach((step, k) => out.push({ at: `${at}.steps[${k}].text`, s: step.text }));
    });
  });
  return out;
}

/** Check a unit's description file (SPEC 10.10, second list). */
export function checkUnitContent(args: {
  where: string;
  unit: UnitContent;
  curUnit: CurriculumUnit;
  index: TopicIndex;
  /** skill ids that have a question generator in src/practice/ */
  generators: Set<string>;
}): string[] {
  const { where, unit, curUnit, index, generators } = args;
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${where}: ${msg}`);
  const unitSkills = new Set(curUnit.skills);

  const practiced = (skill: string, at: string) => {
    if (!unitSkills.has(skill)) err(`${at}: skill "${skill}" is not a skill of this unit`);
    const info = index.skills.get(skill);
    if (!info) err(`${at}: unknown skill "${skill}"`);
    else if (info.check !== 'auto') err(`${at}: skill "${skill}" has check: ${info.check}, so it has no questions`);
    else if (!generators.has(skill)) err(`${at}: skill "${skill}" has no question generator (src/practice/${skill.replace('.', '/')}.ts)`);
  };

  for (const id of duplicates(unit.lessons.map((l) => l.id))) err(`lesson id "${id}" is used twice`);
  unit.lessons.forEach((lesson, i) => {
    if (!unitSkills.has(lesson.skill)) err(`lessons[${i}]: skill "${lesson.skill}" is not a skill of this unit`);
    lesson.blocks.forEach((block, j) => {
      const at = `lessons[${i}].blocks[${j}]`;
      if ((block.type === 'model' || block.type === 'steps') && !index.models.has(block.model)) {
        err(`${at}: unknown model "${block.model}"`);
      }
      if (block.type === 'try') practiced(block.skill, at);
    });
  });
  if (unit.practice) {
    unit.practice.forEach((skill, i) => practiced(skill, `practice[${i}]`));
  } else {
    // No "practice": the page practises every check: auto skill of the unit (SPEC 10.3).
    for (const skill of curUnit.skills) {
      if (index.skills.get(skill)?.check === 'auto') practiced(skill, 'practice (not given, so every check: auto skill)');
    }
  }

  const sentences = unitSentences(unit);
  const seen = new Map<string, string>();
  for (const { at, s } of sentences) {
    if (seen.has(s.id)) err(`${at}: sentence id "${s.id}" is already used at ${seen.get(s.id)}`);
    else seen.set(s.id, at);
  }
  for (const id of duplicates(unit.sources.map((s) => s.id))) err(`source "${id}" is listed twice`);
  if (unit.status === 'published') {
    for (const { at, s } of sentences) {
      if (s.status !== 'verified') err(`${at}: unit is "published" but "${s.id}" is "${s.status}"; only "verified" is allowed`);
    }
  }
  return errors;
}

/** Check a language's glossary file. */
export function checkWords(where: string, file: WordsFile): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(`${where}: ${msg}`);
  const sourceIds = new Set(file.sources.map((s) => s.id));
  for (const id of duplicates(file.sources.map((s) => s.id))) err(`source "${id}" is listed twice`);
  for (const id of duplicates(file.terms.map((t) => t.id))) err(`term "${id}" is listed twice`);
  file.terms.forEach((term, i) => {
    if (term.id !== termId(term.en)) err(`terms[${i}]: id must be "${termId(term.en)}" (the English term in lowercase, spaces as "-")`);
    if (term.source !== undefined && !sourceIds.has(term.source)) err(`terms[${i}]: unknown source "${term.source}"`);
  });
  return errors;
}

/**
 * Check a language's curriculum translation (SPEC 10.6).
 * A translation whose English differs from the curriculum is out of date: a warning while the
 * unit is a draft (or has no page), an error when the unit is published.
 */
export function checkTranslation(args: {
  where: string;
  file: CurriculumTranslation;
  cur: CurriculumFile;
  index: TopicIndex;
  statusOf: (key: string) => UnitStatus | undefined;
}): { errors: string[]; warnings: string[] } {
  const { where, file, cur, index, statusOf } = args;
  const errors: string[] = [];
  const warnings: string[] = [];
  const units = new Map(cur.units.map((u) => [unitKey(u.grade, u.topic), u]));

  for (const [id, s] of Object.entries(file.strands)) {
    const strand = index.strands.get(id);
    if (!strand) errors.push(`${where}: strands: unknown strand "${id}"`);
    else if (s.en !== strand.title) warnings.push(`${where}: strand "${id}" translation is out of date ("${s.en}" is now "${strand.title}")`);
  }
  for (const [key, t] of Object.entries(file.units)) {
    const unit = units.get(key);
    if (!unit) {
      errors.push(`${where}: units: "${key}" is not a unit of ${cur.country}/${cur.subject}`);
      continue;
    }
    const published = statusOf(key) === 'published';
    const stale: string[] = [];
    if (t.title.en !== unitTitle(index, unit)) stale.push('title');
    if (t.goals.length !== unit.goals.length || t.goals.some((g, i) => g.en !== unit.goals[i])) stale.push('goals');
    if (stale.length > 0) {
      const msg = `${where}: unit ${key}: ${stale.join(' and ')} out of date (English changed in the curriculum)`;
      (published ? errors : warnings).push(msg);
    }
    if (published) {
      for (const s of [t.title, ...t.goals]) {
        if (s.status !== 'verified') errors.push(`${where}: unit ${key} is published but "${s.id}" is "${s.status}"`);
      }
    }
  }
  return { errors, warnings };
}

/** Files allowed under content/ (paths relative to content/, "/" separated). */
const CONTENT_PATHS = [
  /^[a-z]{2}\/[a-z]{2,3}\/(meta|ui)\.json$/,
  /^[a-z]{2}\/[a-z]{2,3}\/data\/[a-z0-9-]+\.json$/,
  /^[a-z]{2}\/[a-z]{2,3}\/[a-z0-9-]+\/(words|prompts|curriculum)\.json$/,
  /^[a-z]{2}\/[a-z]{2,3}\/[a-z0-9-]+\/grade\d+\/[a-z0-9]+(-[a-z0-9]+)*\.json$/,
];

/** Files in content/ that no page would ever read (a typo or an old layout). Dotfiles are ignored. */
export function unexpectedContentFiles(paths: string[]) {
  return paths.filter((p) => !p.split('/').some((part) => part.startsWith('.')) && !CONTENT_PATHS.some((re) => re.test(p)));
}
