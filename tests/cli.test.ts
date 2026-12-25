import { describe, it, expect } from 'vitest';
import { slugify, generateMarkdown, parseIssueBody } from '../scripts/add-link.ts';
import { parseFeedIssueBody, extractFeedMetadata } from '../scripts/add-feed.ts';

describe('CLI Link Helper', () => {
  it('slugifies titles properly', () => {
    expect(slugify('All In on SQLite: Running Databases on the Edge!')).toBe(
      'all-in-on-sqlite-running-databases-on-th'
    );
    expect(slugify('  Spaced  Repetition for Efficient Learning  ')).toBe(
      'spaced-repetition-for-efficient-learning'
    );
  });

  it('generates valid Astro Markdown frontmatter', () => {
    const md = generateMarkdown({
      title: 'Test Article "Quotes"',
      url: 'https://example.com/test',
      date: '2026-09-17',
      tags: ['systems', 'databases'],
      notes: 'This is a test note.',
      author: 'Tester',
      via: 'hn',
    });

    expect(md).toContain('title: "Test Article \\"Quotes\\""');
    expect(md).toContain('url: "https://example.com/test"');
    expect(md).toContain('date: 2026-09-17');
    expect(md).toContain('tags: ["systems", "databases"]');
    expect(md).toContain('author: "Tester"');
    expect(md).toContain('via: "hn"');
    expect(md).toContain('This is a test note.');

    const backslashMd = generateMarkdown({
      title: 'Path C:\\tmp\\"quoted"',
      url: 'https://example.com/path',
      date: '2026-09-17',
      tags: ['systems'],
      notes: 'Note.',
    });
    expect(backslashMd).toContain('title: "Path C:\\\\tmp\\\\\\"quoted\\""');
  });

  it('parses GitHub Issue Form body correctly', () => {
    const issueBody = `
### URL

https://fly.io/blog/all-in-on-sqlite/

### Tags

systems, databases

### Notes / Takeaway

Great deep dive into edge databases.
`;
    const parsed = parseIssueBody(issueBody);
    expect(parsed.url).toBe('https://fly.io/blog/all-in-on-sqlite/');
    expect(parsed.tags).toEqual(['systems', 'databases']);
    expect(parsed.notes).toBe('Great deep dive into edge databases.');
  });

  it('handles empty/placeholder issue form values gracefully', () => {
    const issueBody = `
### URL

https://example.com

### Tags

_No response_

### Notes / Takeaway

_No response_
`;
    const parsed = parseIssueBody(issueBody);
    expect(parsed.url).toBe('https://example.com');
    expect(parsed.tags).toEqual(['reads']);
    expect(parsed.notes).toBe('');
  });

  it('falls back to raw URL in title or body when not using form', () => {
    const parsed = parseIssueBody('Check this out: https://simonwillison.net/2026/til', 'Dispatch: new link');
    expect(parsed.url).toBe('https://simonwillison.net/2026/til');
    expect(parsed.tags).toEqual(['reads']);
    expect(parsed.title).toBe('');
  });

  it('prefers explicit Title field over issue title', () => {
    const issueBody = `
### URL

https://weatherribbon.com/

### Title

Weather Ribbon

### Tags

weather, climate
`;
    const parsed = parseIssueBody(issueBody, 'Dispatch: Something Else');
    expect(parsed.title).toBe('Weather Ribbon');
    expect(parsed.url).toBe('https://weatherribbon.com/');
  });

  it('falls back to stripped issue title when Title field is blank', () => {
    const issueBody = `
### URL

https://statisticsbyjim.com/basics/7-statistical-rules-of-thumb/

### Title

_No response_

### Tags

statistics
`;
    const parsed = parseIssueBody(issueBody, 'Dispatch: 7 Statistical Rules of Thumb');
    expect(parsed.title).toBe('7 Statistical Rules of Thumb');
  });

  it('ignores generic or empty issue titles so scraping can run', () => {
    expect(parseIssueBody('### URL\n\nhttps://example.com', 'Dispatch: ').title).toBe('');
    expect(parseIssueBody('### URL\n\nhttps://example.com', 'Dispatch: Add new link').title).toBe('');
    expect(parseIssueBody('### URL\n\nhttps://example.com', 'Dispatch: https://example.com').title).toBe('');
  });
});

describe('CLI Feed Helper', () => {
  it('parses Feed Issue Form body correctly', () => {
    const issueBody = `
### Feed URL

https://wornandwound.com/feed/

### Category

watches

### Publication / Site Name

Worn & Wound

### Description

Independent watch reviews and guides.
`;
    const parsed = parseFeedIssueBody(issueBody);
    expect(parsed.url).toBe('https://wornandwound.com/feed/');
    expect(parsed.tags).toEqual(['watches']);
    expect(parsed.category).toBe('watches');
    expect(parsed.name).toBe('Worn & Wound');
    expect(parsed.description).toBe('Independent watch reviews and guides.');
  });

  it('parses multi-tag Feed Issue Form body correctly', () => {
    const issueBody = `
### Feed URL

https://www.fharrell.com/index.xml

### Tags

stats, modeling

### Publication / Site Name

Statistical Thinking
`;
    const parsed = parseFeedIssueBody(issueBody);
    expect(parsed.url).toBe('https://www.fharrell.com/index.xml');
    expect(parsed.tags).toEqual(['stats', 'modeling']);
    expect(parsed.name).toBe('Statistical Thinking');
    expect(parsed.companionLink).toBeUndefined();
  });

  it('parses optional secondary link fields from Feed Issue Form body', () => {
    const issueBody = `
### Feed URL

https://xkcd.com/atom.xml

### Tags

comics, culture, math

### Publication / Site Name

xkcd

### Description

_No response_

### Secondary Link Label

explain xkcd

### Secondary Link Match Pattern

^https?://(?:www\\.)?xkcd\\.com/(\\d+)/?$

### Secondary Link URL Template

https://www.explainxkcd.com/wiki/index.php/$1
`;
    const parsed = parseFeedIssueBody(issueBody);
    expect(parsed.url).toBe('https://xkcd.com/atom.xml');
    expect(parsed.description).toBe('');
    expect(parsed.companionLink).toEqual({
      label: 'EXPLAIN_XKCD',
      pattern: '^https?://(?:www\\.)?xkcd\\.com/(\\d+)/?$',
      template: 'https://www.explainxkcd.com/wiki/index.php/$1',
    });
  });

  it('extracts metadata from RSS channel XML', () => {
    const xml = `
      <rss version="2.0">
        <channel>
          <title>Test Watch Blog</title>
          <link>https://watchblog.example.com</link>
          <description>Horology and watchmaking.</description>
        </channel>
      </rss>
    `;
    const meta = extractFeedMetadata(xml, 'https://watchblog.example.com/rss.xml');
    expect(meta.name).toBe('Test Watch Blog');
    expect(meta.site).toBe('https://watchblog.example.com');
    expect(meta.description).toBe('Horology and watchmaking.');
  });
});


