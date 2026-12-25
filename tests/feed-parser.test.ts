import { describe, it, expect } from 'vitest';
import { parseXmlFeed, cleanText } from '../src/lib/feed-parser';

describe('Feed Parser', () => {
  it('cleans HTML tags and entities properly', () => {
    const raw = '<div>Hello &amp; <b>World</b> &lt;&gt; &quot;&#39;</div>';
    expect(cleanText(raw)).toBe("Hello & World <> \"'");
  });

  it('strips nested script/style tags and avoids double-unescaping entities', () => {
    const nested = '<scrip<script>bad</script>t>alert(1)</script >Safe<style>body{}</style >';
    expect(cleanText(nested)).toBe('Safe');
    expect(cleanText('Before<script>unclosed()')).toBe('Before');
    expect(cleanText('&amp;lt;script&amp;gt;')).toBe('&lt;script&gt;');
  });

  it('strips escaped HTML tags inside feed content/description', () => {
    const raw = '&lt;p&gt;Yesterday was &lt;a href="https://x.ai/news/grok-4-7"&gt;Grok 4.7&lt;/a&gt; (&lt;a href="https://news.ycombinator.com/item?id=49788838#49790209"&gt;pelicans&lt;/a&gt;) and &lt;a href="https://mimo.xiaomi.com/mimo-v2-6"&gt;MiMo&lt;/a&gt;&lt;/p&gt;';
    expect(cleanText(raw)).toBe('Yesterday was Grok 4.7 (pelicans) and MiMo');
  });

  it('parses standard RSS 2.0 XML correctly', () => {
    const mockRss = `
      <?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Test Channel</title>
          <link>https://example.com</link>
          <item>
            <title>First RSS Item</title>
            <link>https://example.com/post-1</link>
            <pubDate>Mon, 15 Sep 2026 12:00:00 GMT</pubDate>
            <description>This is a summary of post 1.</description>
          </item>
          <item>
            <title>Second RSS Item</title>
            <link>https://example.com/post-2</link>
            <pubDate>Tue, 16 Sep 2026 14:00:00 GMT</pubDate>
            <description>This is a summary of post 2.</description>
          </item>
        </channel>
      </rss>
    `;

    const source = { name: 'Test Blog', url: 'https://example.com/rss.xml', category: 'tech' };
    const items = parseXmlFeed(mockRss, source, 5);

    expect(items.length).toBe(2);
    expect(items[0].title).toBe('First RSS Item');
    expect(items[0].link).toBe('https://example.com/post-1');
    expect(items[0].sourceName).toBe('Test Blog');
    expect(items[0].sourceCategory).toBe('tech');
    expect(items[0].snippet).toBe('This is a summary of post 1.');
  });

  it('parses Atom 1.0 XML correctly', () => {
    const mockAtom = `
      <?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Test Atom Feed</title>
        <entry>
          <title>First Atom Entry</title>
          <link href="https://atom.example.com/entry-1" />
          <updated>2026-09-17T10:00:00Z</updated>
          <summary>Atom summary snippet.</summary>
        </entry>
      </feed>
    `;

    const source = { name: 'Atom Blog', url: 'https://atom.example.com/atom.xml', category: 'systems' };
    const items = parseXmlFeed(mockAtom, source, 5);

    expect(items.length).toBe(1);
    expect(items[0].title).toBe('First Atom Entry');
    expect(items[0].link).toBe('https://atom.example.com/entry-1');
    expect(items[0].sourceName).toBe('Atom Blog');
    expect(items[0].snippet).toBe('Atom summary snippet.');
    expect(items[0].companionLink).toBeUndefined();
  });

  it('derives a companion link using a source pattern and template (e.g. explain xkcd)', () => {
    const mockXkcdAtom = `
      <?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>xkcd.com</title>
        <entry>
          <title>Monthly</title>
          <link href="https://xkcd.com/3339/" rel="alternate" />
          <updated>2026-12-18T00:00:00Z</updated>
          <summary type="html">&lt;img src="https://imgs.xkcd.com/comics/monthly.png" title="Hover text" alt="Hover text" /&gt;</summary>
        </entry>
      </feed>
    `;

    const source = {
      name: 'xkcd',
      url: 'https://xkcd.com/atom.xml',
      tags: ['comics'],
      companionLink: {
        label: 'EXPLAIN_XKCD',
        pattern: '^https?://(?:www\\.)?xkcd\\.com/(\\d+)/?$',
        template: 'https://www.explainxkcd.com/wiki/index.php/$1',
      },
    };
    const items = parseXmlFeed(mockXkcdAtom, source, 5);

    expect(items.length).toBe(1);
    expect(items[0].companionLink).toEqual({
      label: 'EXPLAIN_XKCD',
      url: 'https://www.explainxkcd.com/wiki/index.php/3339',
    });
  });

  it('derives a companion link using {url} template without a regex pattern', () => {
    const mockRss = `
      <rss version="2.0">
        <channel>
          <item>
            <title>Deep Dive</title>
            <link>https://example.com/post/42</link>
            <pubDate>Mon, 15 Sep 2026 12:00:00 GMT</pubDate>
          </item>
        </channel>
      </rss>
    `;

    const source = {
      name: 'Example',
      url: 'https://example.com/rss.xml',
      tags: ['tech'],
      companionLink: {
        label: 'archive link',
        template: 'https://archive.ph/{url}',
      },
    };
    const items = parseXmlFeed(mockRss, source, 5);

    expect(items[0].companionLink).toEqual({
      label: 'ARCHIVE_LINK',
      url: 'https://archive.ph/https%3A%2F%2Fexample.com%2Fpost%2F42',
    });
  });

  it('handles empty or malformed XML gracefully', () => {
    const source = { name: 'Empty', url: 'https://example.com', category: 'none' };
    expect(parseXmlFeed('', source)).toEqual([]);
    expect(parseXmlFeed('<corrupt>xml</corrupt>', source)).toEqual([]);
  });
});
