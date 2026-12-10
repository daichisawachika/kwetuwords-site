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

- `content/<country>/<language>/meta.json` describes a language; `content/<country>/<language>/grade<N>/<unit>.json` is a unit.
  Adding a file adds the page, the listing entry and (later) the language switch. Nothing else is copied per language.
- `src/lib/` holds the data format and the logic, without any Astro dependency, so it can be unit-tested.
- The site is static, uses no UI framework, and loads nothing from outside (no CDN, fonts or analytics).
- Pushes to `main` are built and published to GitHub Pages by `.github/workflows/deploy.yml`.
- `reference/` is for reference material only. It is not built or deployed.

Contributor rules for this repository are in [CLAUDE.md](CLAUDE.md).
