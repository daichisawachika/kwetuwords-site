// Data formats (docs/SPEC.md chapter 10). Pure zod, no Astro runtime imports,
// so Vitest can test them directly. Cross-file rules live in checks.ts.
import { z } from 'astro/zod';

export const SENTENCE_STATUSES = ['verified', 'ai_written'] as const;
export const TERM_STATUSES = ['verified', 'ai_written', 'attested', 'conflict'] as const;
export const UNIT_STATUSES = ['draft', 'published'] as const;
export const PLAN_KINDS = ['revision', 'assessment'] as const;

const nonEmpty = z.string().min(1);
/** Ids used in URLs and data: lowercase words joined by hyphens, e.g. "add-subtract", "shapes-2d". */
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lowercase words joined by "-"');
/** Skill ids: "<topic>.<skill>", e.g. "fractions.add-sub". */
export const skillIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*\.[a-z0-9]+(-[a-z0-9]+)*$/, 'must be "<topic>.<skill>"');
const positiveInt = z.number().int().positive();
const grade = z.number().int().min(0);
const params = z.record(z.string(), z.unknown());

// ------------------------------------------------------------------ text

export const sentenceSchema = z.strictObject({
  id: nonEmpty,
  en: nonEmpty,
  local: nonEmpty,
  status: z.enum(SENTENCE_STATUSES),
});

export const termSchema = z.strictObject({
  id: nonEmpty,
  en: nonEmpty,
  local: nonEmpty,
  status: z.enum(TERM_STATUSES),
  source: nonEmpty.optional(),
});

export const sourceSchema = z.strictObject({
  id: nonEmpty,
  title: nonEmpty,
  url: z.url({ protocol: /^https$/ }),
});

// ------------------------------------------------- content/<c>/<l>/meta.json

export const languageMetaSchema = z.strictObject({
  country: z.string().regex(/^[a-z]{2}$/, 'country must be a 2-letter lowercase code, e.g. "za"'),
  country_name: nonEmpty,
  language: z.string().regex(/^[a-z]{2,3}$/, 'language must be a 2-3 letter lowercase code, e.g. "xh"'),
  language_name: nonEmpty,
});

// ------------------------------------------- curriculum/topics/<subject>.yaml (10.1)

export const topicsFileSchema = z.strictObject({
  subject: slug,
  /** the subject's name on the pages, e.g. "Maths" */
  title: nonEmpty,
  strands: z.array(z.strictObject({ id: slug, title: nonEmpty })).min(1),
  models: z.array(z.strictObject({ id: slug, title: nonEmpty })),
  topics: z
    .array(
      z.strictObject({
        id: slug,
        strand: slug,
        title: nonEmpty,
        after: z.array(slug).optional(),
        models: z.array(slug),
        /** param name -> what it means */
        params: z.record(z.string(), nonEmpty),
        skills: z
          .array(
            z.strictObject({
              id: slug,
              title: nonEmpty,
              check: z.enum(['auto', 'none']),
              data: slug.optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});

// ----------------------------------------- curriculum/<country>/<subject>.yaml (10.2)

export const curriculumUnitSchema = z.strictObject({
  grade,
  topic: slug,
  title: nonEmpty.optional(),
  goals: z.array(nonEmpty).min(1),
  skills: z.array(skillIdSchema).min(1),
  params: params.optional(),
  words: z.array(nonEmpty),
  ref: z.strictObject({
    source: nonEmpty,
    topics: z.array(nonEmpty).min(1),
    pages: z.array(positiveInt).min(1),
  }),
});

export const planUnitItemSchema = z.strictObject({
  units: z.array(slug).min(1),
  time: z.number().positive(),
  focus: nonEmpty.optional(),
  /** per unit (topic id): params for this term, replacing the unit params */
  params: z.record(slug, params).optional(),
  /** per unit (topic id): the skills taught in this term */
  skills: z.record(slug, z.array(skillIdSchema).min(1)).optional(),
});

export const planKindItemSchema = z.strictObject({
  kind: z.enum(PLAN_KINDS),
  time: z.number().positive(),
});

export const planItemSchema = z.union([planUnitItemSchema, planKindItemSchema]);

export const curriculumFileSchema = z.strictObject({
  id: nonEmpty,
  country: z.string().regex(/^[a-z]{2}$/),
  subject: slug,
  grade_label: nonEmpty,
  grades: z.array(grade).min(1),
  period: z.strictObject({ label: nonEmpty, count: positiveInt }),
  number_format: z.strictObject({ decimal: nonEmpty, group: z.string() }),
  currency: z.strictObject({
    code: z.string().regex(/^[A-Z]{3}$/),
    major: nonEmpty,
    minor: nonEmpty,
    minor_per_major: positiveInt,
  }),
  time: z.array(z.strictObject({ grades: z.array(grade).min(1), unit: nonEmpty, per_term: z.number().positive() })).min(1),
  sources: z.array(
    z.strictObject({
      id: nonEmpty,
      title: nonEmpty,
      publisher: nonEmpty,
      year: positiveInt,
      grades: z.array(grade),
      note: nonEmpty.optional(),
    }),
  ),
  units: z.array(curriculumUnitSchema).min(1),
  plan: z.array(z.strictObject({ grade, term: positiveInt, items: z.array(planItemSchema).min(1) })),
});

// ------------------------------- content/<c>/<l>/<subject>/grade<N>/<topic>.json (10.3)

const blockSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), sentences: z.array(sentenceSchema).min(1).max(3) }),
  z.strictObject({ type: z.literal('model'), model: slug, props: params, alt: sentenceSchema }),
  z.strictObject({
    type: z.literal('steps'),
    model: slug,
    steps: z.array(z.strictObject({ props: params, text: sentenceSchema })).min(1),
  }),
  z.strictObject({ type: z.literal('try'), skill: skillIdSchema, count: z.number().int().min(2).max(3) }),
]);

export const unitContentSchema = z.strictObject({
  status: z.enum(UNIT_STATUSES),
  lessons: z.array(
    z.strictObject({
      id: slug,
      skill: skillIdSchema,
      heading: sentenceSchema,
      blocks: z.array(blockSchema).min(1),
    }),
  ),
  practice: z.array(skillIdSchema).optional(),
  sources: z.array(sourceSchema),
});

// ------------------------------------ content/<c>/<l>/<subject>/words.json (10.4)

export const wordsFileSchema = z.strictObject({
  terms: z.array(termSchema),
  sources: z.array(sourceSchema),
});

// ------------------------------- content/<c>/<l>/<subject>/curriculum.json (10.6)

export const curriculumTranslationSchema = z.strictObject({
  strands: z.record(slug, sentenceSchema),
  /** key: "<grade>/<topic>" */
  units: z.record(
    z.string().regex(/^\d+\/[a-z0-9]+(-[a-z0-9]+)*$/, 'key must be "<grade>/<topic>"'),
    z.strictObject({ title: sentenceSchema, goals: z.array(sentenceSchema) }),
  ),
});

export type LanguageMeta = z.infer<typeof languageMetaSchema>;
export type Sentence = z.infer<typeof sentenceSchema>;
export type Term = z.infer<typeof termSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type TopicsFile = z.infer<typeof topicsFileSchema>;
export type Topic = TopicsFile['topics'][number];
export type CurriculumFile = z.infer<typeof curriculumFileSchema>;
export type CurriculumUnit = z.infer<typeof curriculumUnitSchema>;
export type PlanItem = z.infer<typeof planItemSchema>;
export type UnitContent = z.infer<typeof unitContentSchema>;
export type WordsFile = z.infer<typeof wordsFileSchema>;
export type CurriculumTranslation = z.infer<typeof curriculumTranslationSchema>;
export type UnitStatus = (typeof UNIT_STATUSES)[number];
