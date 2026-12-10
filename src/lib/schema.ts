// Data format of everything under content/. Pure zod, no Astro runtime imports,
// so Vitest can test it directly.
import { z } from 'astro/zod';

/** Status of a sentence. Terms may additionally be `attested` or `conflict`. */
export const SENTENCE_STATUSES = ['verified', 'ai_written'] as const;
export const TERM_STATUSES = ['verified', 'ai_written', 'attested', 'conflict'] as const;
export const UNIT_STATUSES = ['draft', 'published'] as const;

const nonEmpty = z.string().min(1);

/** content/<country>/<language>/meta.json */
export const languageMetaSchema = z.strictObject({
  country: z.string().regex(/^[a-z]{2}$/, 'country must be a 2-letter lowercase code, e.g. "za"'),
  country_name: nonEmpty,
  language: z.string().regex(/^[a-z]{2,3}$/, 'language must be a 2-3 letter lowercase code, e.g. "xh"'),
  language_name: nonEmpty,
});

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

export const lessonSchema = z.strictObject({
  type: nonEmpty,
  heading: sentenceSchema,
  body: sentenceSchema,
});

export const unitSchema = z
  .strictObject({
    status: z.enum(UNIT_STATUSES),
    subject: nonEmpty,
    grade: z.number().int().min(0),
    title: sentenceSchema,
    lessons: z.array(lessonSchema),
    practice: z.array(nonEmpty),
    glossary: z.array(termSchema),
    sources: z.array(sourceSchema),
  })
  .superRefine((unit, ctx) => {
    // Sentences and terms share one id space: review notes refer to them by id.
    const seen = new Map<string, string>();
    const items = [
      { path: ['title'], item: unit.title },
      ...unit.lessons.flatMap((lesson, i) => [
        { path: ['lessons', i, 'heading'], item: lesson.heading },
        { path: ['lessons', i, 'body'], item: lesson.body },
      ]),
      ...unit.glossary.map((item, i) => ({ path: ['glossary', i], item })),
    ];
    for (const { path, item } of items) {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, 'id'],
          message: `duplicate id "${item.id}" (already used at ${seen.get(item.id)})`,
        });
      } else {
        seen.set(item.id, path.join('.'));
      }
    }

    const sourceIds = new Set<string>();
    unit.sources.forEach((source, i) => {
      if (sourceIds.has(source.id)) {
        ctx.addIssue({ code: 'custom', path: ['sources', i, 'id'], message: `duplicate source id "${source.id}"` });
      }
      sourceIds.add(source.id);
    });
    unit.glossary.forEach((term, i) => {
      if (term.source !== undefined && !sourceIds.has(term.source)) {
        ctx.addIssue({
          code: 'custom',
          path: ['glossary', i, 'source'],
          message: `unknown source "${term.source}" (add it to "sources")`,
        });
      }
    });

    // A published unit may contain only verified home-language text.
    if (unit.status === 'published') {
      for (const { path, item } of items) {
        if (item.status !== 'verified') {
          ctx.addIssue({
            code: 'custom',
            path: [...path, 'status'],
            message: `unit is "published" but "${item.id}" is "${item.status}"; only "verified" is allowed`,
          });
        }
      }
    }
  });

export type LanguageMeta = z.infer<typeof languageMetaSchema>;
export type Sentence = z.infer<typeof sentenceSchema>;
export type Term = z.infer<typeof termSchema>;
export type Unit = z.infer<typeof unitSchema>;
export type UnitStatus = (typeof UNIT_STATUSES)[number];
