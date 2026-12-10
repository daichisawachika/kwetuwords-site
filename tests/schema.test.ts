import { describe, expect, it } from 'vitest';
import { languageMetaSchema, unitSchema } from '../src/lib/schema';

const sentence = (id: string, status: 'verified' | 'ai_written' = 'ai_written') => ({
  id,
  en: `en ${id}`,
  local: `local ${id}`,
  status,
});

const validUnit = () => ({
  status: 'draft',
  subject: 'mathematics',
  grade: 6,
  title: sentence('title'),
  lessons: [{ type: 'meaning', heading: sentence('s1T'), body: sentence('s1P') }],
  practice: ['name', 'compare'],
  glossary: [{ id: 'w1', en: 'numerator', local: 'x', status: 'attested', source: 'dictionary' }],
  sources: [{ id: 'dictionary', title: 'A dictionary', url: 'https://example.org/dictionary' }],
});

const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((i) => i.message) ?? [];

describe('languageMetaSchema', () => {
  it('accepts the meta.json from the spec', () => {
    const meta = { country: 'za', country_name: 'South Africa', language: 'xh', language_name: 'isiXhosa' };
    expect(languageMetaSchema.safeParse(meta).success).toBe(true);
  });

  it('rejects bad codes and unknown keys', () => {
    const meta = { country: 'za', country_name: 'South Africa', language: 'xh', language_name: 'isiXhosa' };
    expect(languageMetaSchema.safeParse({ ...meta, country: 'ZA' }).success).toBe(false);
    expect(languageMetaSchema.safeParse({ ...meta, language: 'isiXhosa' }).success).toBe(false);
    expect(languageMetaSchema.safeParse({ ...meta, extra: 1 }).success).toBe(false);
  });
});

describe('unitSchema', () => {
  it('accepts a valid draft unit', () => {
    expect(unitSchema.safeParse(validUnit()).success).toBe(true);
  });

  it('allows ai_written text in a draft unit', () => {
    const unit = validUnit();
    unit.glossary.push({ id: 'w2', en: 'a', local: 'b', status: 'ai_written' } as never);
    expect(unitSchema.safeParse(unit).success).toBe(true);
  });

  it('fails a published unit that contains anything but verified text', () => {
    const unit = { ...validUnit(), status: 'published' };
    const result = unitSchema.safeParse(unit);
    expect(result.success).toBe(false);
    expect(messages(result).join('\n')).toMatch(/published/);
  });

  it('accepts a published unit when everything is verified', () => {
    const unit = {
      ...validUnit(),
      status: 'published',
      title: sentence('title', 'verified'),
      lessons: [{ type: 'meaning', heading: sentence('s1T', 'verified'), body: sentence('s1P', 'verified') }],
      glossary: [{ id: 'w1', en: 'numerator', local: 'x', status: 'verified', source: 'dictionary' }],
    };
    expect(unitSchema.safeParse(unit).success).toBe(true);
  });

  it('does not allow attested or conflict on a sentence (terms only)', () => {
    for (const status of ['attested', 'conflict']) {
      const unit = { ...validUnit(), title: { ...sentence('title'), status } };
      expect(unitSchema.safeParse(unit).success).toBe(false);
    }
  });

  it('rejects duplicate ids, because review notes refer to ids', () => {
    const unit = validUnit();
    unit.lessons[0]!.body.id = 'title';
    expect(messages(unitSchema.safeParse(unit)).join('\n')).toMatch(/duplicate id "title"/);
  });

  it('rejects a glossary source that is not listed in sources', () => {
    const unit = validUnit();
    unit.glossary[0]!.source = 'nowhere';
    expect(messages(unitSchema.safeParse(unit)).join('\n')).toMatch(/unknown source "nowhere"/);
  });

  it('rejects non-https source urls and unknown keys', () => {
    const unit = validUnit();
    unit.sources[0]!.url = 'javascript:alert(1)';
    expect(unitSchema.safeParse(unit).success).toBe(false);
    expect(unitSchema.safeParse({ ...validUnit(), typo: true }).success).toBe(false);
  });
});
