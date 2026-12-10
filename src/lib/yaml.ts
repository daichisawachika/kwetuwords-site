// Reads curriculum YAML. Used by the content loader and by the tests, so both see the same data.
import { parse } from 'yaml';

/**
 * Parse YAML and list every key that has no value. The build stops on any of them.
 *
 * No field in the curriculum formats is ever empty, so an empty key is almost always a text
 * that YAML cut at a comma: in `{id: chance, title: Coin, die or spinner}` the title is "Coin"
 * and "die or spinner" becomes a key with no value. The fix is to quote the text in the file.
 * (The schemas alone would not catch every case: `params` accepts any value, null included.)
 */
export function parseCurriculumYaml(text: string): { data: unknown; problems: string[] } {
  const data: unknown = parse(text);
  const problems: string[] = [];
  const walk = (value: unknown, path: string) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        const id = item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' ? ` "${(item as { id: string }).id}"` : '';
        walk(item, `${path}[${i}]${id}`);
      });
    } else if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      for (const [key, item] of Object.entries(record)) {
        if (item === null || item === undefined) {
          const title = typeof record.title === 'string' && key !== 'title' ? ` (title read as "${record.title}")` : '';
          problems.push(`${path || 'top level'}: "${key}" has no value${title}. If a text was cut at a comma, put the whole text in quotes.`);
        } else {
          walk(item, path ? `${path}.${key}` : key);
        }
      }
    }
  };
  walk(data, '');
  return { data, problems };
}
