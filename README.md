# Paper Trail

[![Astro](https://img.shields.io/badge/Astro_7.5-000000?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![TypeScript](https://img.shields.io/badge/TypeScript_6.0-000000?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vitest](https://img.shields.io/badge/Vitest_5-000000?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev)
[![Node.js](https://img.shields.io/badge/Node.js_24+-000000?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-000000?style=flat-square&logo=cloudflareworkers&logoColor=white)](https://workers.cloudflare.com)
[![RSS 2.0](https://img.shields.io/badge/RSS_2.0-000000?style=flat-square&logo=rss&logoColor=white)](https://rss.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-000000?style=flat-square)](LICENSE)

A personal link log, RSS aggregator, and blogroll built with Astro.

- `/`: Curated links with search and tag filters
- `/radar`: Automated RSS stream from followed blogs
- `/feeds`: Directory of followed sources with OPML export
- `/launches`: Global rocket launch telemetry, pad maps, and live countdowns
- `/rss.xml`: Outbound RSS 2.0 feed
- `/feeds.opml`: OPML export of followed feeds

## Quickstart

```bash
npm install
npm run dev       # Start dev server (http://localhost:4321)
npm test          # Run Vitest test suite
npm run check     # Typecheck Astro and TypeScript
npm run build     # Build static output to dist/
```

## Adding Links

### CLI

Scrapes page title and description automatically with zero extra dependencies:

```bash
npm run add "https://fly.io/blog/all-in-on-sqlite/" "Notes on edge SQLite" "systems,databases"
```

Preview frontmatter without writing to disk:

```bash
npm run add "https://example.com" --test
```

### Mobile (GitHub Issue)

Open a **New Dispatch** issue on GitHub. An automated workflow scrapes metadata, creates a branch, and opens a Pull Request for 1-tap mobile review and merge.

### Manual

Add a markdown file to `src/content/links/`:

```markdown
---
title: "Article Title"
url: "https://example.com"
date: 2026-09-20
tags: ["systems", "databases"]
author: "Author"
via: "example.com"
---

Notes go here.
```

## Configuring Feeds

### CLI

Verify and add an RSS or Atom feed automatically:

```bash
npm run add:feed "https://wornandwound.com/feed/" "watches"
```

### Mobile (GitHub Issue)

Open a **New RSS Feed** issue on GitHub. An automated workflow validates the feed, updates `src/data/feeds.json`, and opens a Pull Request.

### Manual

Add an entry to `src/data/feeds.json`:

```json
[
  {
    "name": "Gwern Branwen",
    "url": "https://gwern.net/feed",
    "site": "https://gwern.net",
    "category": "essays",
    "description": "Explorations of psychology, statistics, and AI."
  }
]
```

Feeds are polled at build time to generate `/radar`.

## Deployment

Pushes to `main` trigger `.github/workflows/deploy.yml` to build and deploy to Cloudflare Workers via GitHub Actions. A scheduled cron every 2 hours rebuilds the site to keep `/radar` updated, while `/launches` telemetry refreshes every 6 hours.


