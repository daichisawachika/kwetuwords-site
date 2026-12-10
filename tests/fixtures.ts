// Small, valid data in the formats of docs/SPEC.md chapter 10. Each function returns a fresh copy,
// so a test can break it without affecting the others.
import type {
  CurriculumFile,
  CurriculumTranslation,
  LanguageMeta,
  Sentence,
  TopicsFile,
  UnitContent,
  WordsFile,
} from '../src/lib/schema';

export const sentence = (id: string, en: string, status: Sentence['status'] = 'ai_written'): Sentence => ({
  id,
  en,
  local: `${en} (xh)`,
  status,
});

export const topicsFile = (): TopicsFile => ({
  subject: 'maths',
  title: 'Maths',
  strands: [
    { id: 'number', title: 'Numbers and operations' },
    { id: 'geometry', title: 'Shape and space' },
  ],
  models: [
    { id: 'counters', title: 'Counters' },
    { id: 'fraction-bar', title: 'Fraction bar' },
  ],
  topics: [
    {
      id: 'counting',
      strand: 'number',
      title: 'Counting',
      models: ['counters'],
      params: { max: 'Largest number' },
      skills: [
        { id: 'count-objects', title: 'Count a group', check: 'auto' },
        { id: 'estimate', title: 'Estimate how many', check: 'none' },
      ],
    },
    {
      id: 'place-value',
      strand: 'number',
      title: 'Place value',
      models: ['counters'],
      params: { digits: 'Number of digits' },
      skills: [{ id: 'expand', title: 'Split a number into its places', check: 'auto' }],
    },
    {
      id: 'fractions',
      strand: 'number',
      title: 'Fractions',
      after: ['counting'],
      models: ['fraction-bar'],
      params: { denominators: 'Denominators used' },
      skills: [
        { id: 'name', title: 'Name the fraction', check: 'auto' },
        { id: 'compare', title: 'Compare fractions', check: 'auto' },
      ],
    },
    {
      id: 'shapes',
      strand: 'geometry',
      title: '2-D shapes',
      models: [],
      params: {},
      skills: [{ id: 'name', title: 'Name a shape', check: 'auto' }],
    },
  ],
});

const ref = { source: 'caps-fp', topics: ['1.1'], pages: [10] };

export const curriculumFile = (): CurriculumFile => ({
  id: 'za-maths',
  country: 'za',
  subject: 'maths',
  grade_label: 'Grade',
  grades: [1, 2],
  period: { label: 'Term', count: 2 },
  number_format: { decimal: ',', group: ' ' },
  currency: { code: 'ZAR', major: 'R', minor: 'c', minor_per_major: 100 },
  time: [
    { grades: [1], unit: 'lessons', per_term: 10 },
    { grades: [2], unit: 'hours', per_term: 6 },
  ],
  sources: [{ id: 'caps-fp', title: 'Curriculum statement', publisher: 'Publisher', year: 2011, grades: [1, 2] }],
  units: [
    { grade: 1, topic: 'counting', goals: ['I can count to 20.'], skills: ['counting.count-objects', 'counting.estimate'], params: { max: 20 }, words: ['count', 'number'], ref },
    { grade: 1, topic: 'place-value', goals: ['I can split a number into tens and ones.'], skills: ['place-value.expand'], words: ['tens'], ref },
    { grade: 1, topic: 'shapes', goals: ['I can name shapes.'], skills: ['shapes.name'], words: ['circle'], ref },
    { grade: 2, topic: 'counting', goals: ['I can count to 100.'], skills: ['counting.count-objects'], words: ['count'], ref },
    {
      grade: 2,
      topic: 'fractions',
      title: 'Common fractions',
      goals: ['I can name halves and quarters.', 'I can compare fractions.'],
      skills: ['fractions.name', 'fractions.compare', 'counting.count-objects'],
      params: { denominators: [2, 4], max: 10 },
      words: ['fraction', 'equivalent fractions'],
      ref,
    },
  ],
  plan: [
    {
      grade: 1,
      term: 1,
      items: [
        { units: ['counting', 'place-value'], time: 7 },
        { units: ['shapes'], time: 2 },
        { kind: 'assessment', time: 1 },
      ],
    },
    { grade: 1, term: 2, items: [{ units: ['counting'], time: 8 }, { kind: 'revision', time: 2 }] },
    {
      grade: 2,
      term: 1,
      items: [
        { units: ['counting'], time: 2, focus: 'Count in 2s' },
        { units: ['fractions'], time: 4, params: { fractions: { denominators: [2] } } },
      ],
    },
    {
      grade: 2,
      term: 2,
      items: [
        { units: ['fractions'], time: 5, skills: { fractions: ['fractions.compare'] } },
        { kind: 'revision', time: 1 },
      ],
    },
  ],
});

export const meta = (language = 'xh', language_name = 'isiXhosa'): LanguageMeta => ({
  country: 'za',
  country_name: 'South Africa',
  language,
  language_name,
});

/** A unit description for grade 2 fractions. */
export const unitContent = (status: UnitContent['status'] = 'draft'): UnitContent => ({
  status,
  lessons: [
    {
      id: 'equal-parts',
      skill: 'fractions.name',
      heading: sentence('equal-parts.h', 'Equal parts'),
      blocks: [
        { type: 'text', sentences: [sentence('equal-parts.1', 'The parts are the same size.')] },
        { type: 'model', model: 'fraction-bar', props: { parts: 2 }, alt: sentence('equal-parts.alt', 'A bar in 2 equal parts.') },
        { type: 'try', skill: 'fractions.name', count: 3 },
      ],
    },
  ],
  practice: ['fractions.name'],
  sources: [],
});

export const translation = (): CurriculumTranslation => ({
  strands: { number: sentence('strand.number', 'Numbers and operations') },
  units: {
    '2/fractions': {
      title: sentence('2/fractions/title', 'Common fractions'),
      goals: [
        sentence('2/fractions/goal-1', 'I can name halves and quarters.'),
        sentence('2/fractions/goal-2', 'I can compare fractions.'),
      ],
    },
  },
});

export const wordsFile = (): WordsFile => ({
  terms: [
    { id: 'numerator', en: 'numerator', local: 'inyumareyitha', status: 'attested', source: 'dictionary' },
    { id: 'equivalent-fractions', en: 'equivalent fractions', local: '…', status: 'ai_written' },
    { id: 'fraction', en: 'fraction', local: '…', status: 'verified' },
  ],
  sources: [{ id: 'dictionary', title: 'A dictionary', url: 'https://example.org/dictionary' }],
});
