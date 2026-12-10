# KwetuWords

*Learning in the words of home.*

Kwetu is Swahili for “at our home”. KwetuWords is an early project to make school materials in home languages,
side by side with English. Site: <https://kwetuwords.com>

The home-language text is written by AI and has **not** been checked by native speakers. See the About page.

## Develop

Requires Node.js 22.23.4 or newer.

```bash
npm install
npm run dev      # development server
npm run verify   # type check + tests + build + checks on dist/
```

## How it is organised

The site grows by adding data, not by copying code. There are four layers:

| Layer | Where | What |
|---|---|---|
| Shared | `curriculum/topics/<subject>.yaml` | Strands, topics, skills and diagram types, the same in every country |
| Curriculum | `curriculum/<country>/<subject>.yaml` | Units per grade, goals in English, number ranges, teaching order and time per term |
| Language | `content/<country>/<language>/` | `meta.json`; per subject: `curriculum.json` (translated titles and goals), `words.json` (glossary), `grade<N>/<topic>.json` (unit lessons) |
| Code | `src/models/`, `src/practice/` | Diagrams and question generators, one per skill (coming in the next stage) |

- A unit is one topic in one grade. Every unit in the curriculum appears on its grade page, as “Coming soon” until it has lessons.
- URLs: `/za/xh/` (language), `/za/xh/maths/` (subject), `/za/xh/maths/grade6/` (grade map), `/za/xh/maths/words/` (glossary).
- `src/lib/` holds the data formats, the checks and the page model, without any Astro dependency, so it can be unit-tested.
  The build stops when the data breaks a rule (an unknown topic or skill, a term whose times do not add up, an empty
  YAML value such as a title cut at an unquoted comma, a misplaced file, …).
- The site is static, uses no UI framework, and loads nothing from outside (no CDN, fonts or analytics).
- Pushes to `main` are built and published to GitHub Pages by `.github/workflows/deploy.yml`.
- `docs/SPEC.md` is the specification (in Japanese). `docs/CURRICULUM.md` lists the units and goals.
- `reference/` is for reference material only. It is not built or deployed.

Contributor rules for this repository are in [CLAUDE.md](CLAUDE.md).
