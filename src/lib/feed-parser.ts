export interface FeedItem {
  title: string;
  link: string;
  pubDate: Date;
  sourceName: string;
  sourceCategory: string;
  sourceTags: string[];
  snippet: string;
  companionLink?: {
    label: string;
    url: string;
  };
}

export interface CompanionLinkRule {
  label: string;
  template: string;
  pattern?: string;
}

export interface FeedSource {
  name: string;
  url: string;
  site?: string;
  tags?: string[];
  category?: string;
  description?: string;
  companionLink?: CompanionLinkRule;
}

// Helper to resolve tags and category string from FeedSource
export function resolveSourceTags(source: FeedSource): { tags: string[]; category: string } {
  const tags =
    source.tags && source.tags.length > 0
      ? source.tags
      : source.category
        ? source.category.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
        : ['blogs'];
  const category = tags.join(', ');
  return { tags, category };
}

const HTML_ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&#8217;': "'",
  '&#8216;': "'",
  '&#8220;': '"',
  '&#8221;': '"',
  '&#8211;': '-',
  '&#8212;': '-',
};

const ENTITY_RE =
  /&(?:lt|gt|amp|quot|#39|apos|#x27|nbsp|#8217|#8216|#8220|#8221|#8211|#8212);/g;

// Single-pass HTML entity decoder (avoids double-unescaping)
export function decodeHtmlEntities(input: string): string {
  return input.replace(ENTITY_RE, (entity) => HTML_ENTITIES[entity] ?? entity);
}

function stripBlockedTagPass(input: string): string {
  let out = '';
  let i = 0;
  let skipTag: 'script' | 'style' | null = null;

  while (i < input.length) {
    if (input[i] === '<') {
      const next = input[i + 1];
      if (next && /[a-zA-Z/]/.test(next)) {
        const closeIdx = input.indexOf('>', i + 1);
        if (closeIdx === -1) {
          if (skipTag) break;
          const partial = input.slice(i + 1).trim().split(/[\s/]/, 1)[0].toLowerCase();
          if (partial === 'script' || partial === 'style') break;
          out += input.slice(i);
          break;
        }
        const nestedOpen = input.indexOf('<', i + 1);
        if (nestedOpen !== -1 && nestedOpen < closeIdx) {
          if (!skipTag) {
            out += input.slice(i, nestedOpen);
          }
          i = nestedOpen;
          continue;
        }

        const tagContent = input.slice(i + 1, closeIdx).trim();
        const isClosing = tagContent.startsWith('/');
        const tagName = (isClosing ? tagContent.slice(1) : tagContent)
          .split(/[\s/]/, 1)[0]
          .toLowerCase();

        if (!skipTag && !isClosing && (tagName === 'script' || tagName === 'style')) {
          skipTag = tagName;
          i = closeIdx + 1;
          continue;
        }
        if (skipTag && isClosing && tagName === skipTag) {
          skipTag = null;
          i = closeIdx + 1;
          continue;
        }
      }
    }

    if (!skipTag) {
      out += input[i];
    }
    i++;
  }

  return out;
}

function stripRemainingTagPass(input: string): string {
  let out = '';
  let i = 0;

  while (i < input.length) {
    if (input[i] === '<') {
      const next = input[i + 1];
      if (next && /[a-zA-Z/!?]/.test(next)) {
        const closeIdx = input.indexOf('>', i + 1);
        if (closeIdx === -1) {
          break;
        }
        const nestedOpen = input.indexOf('<', i + 1);
        if (nestedOpen !== -1 && nestedOpen < closeIdx) {
          out += input.slice(i, nestedOpen);
          i = nestedOpen;
          continue;
        }
        i = closeIdx + 1;
        continue;
      }
    }
    out += input[i];
    i++;
  }

  return out;
}

// Helper to strip HTML tags and decode common XML/HTML entities
export function cleanText(raw?: string): string {
  if (!raw) return '';
  let text = raw.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1');

  // 1. Decode entities once so escaped markup (like &lt;p&gt; or &lt;a href="..."&gt;) becomes real HTML
  text = decodeHtmlEntities(text);

  // 2. Iteratively strip <script> and <style> blocks until stable
  let previous: string;
  do {
    previous = text;
    text = stripBlockedTagPass(text);
  } while (text !== previous);

  // 3. Iteratively strip remaining HTML tags until stable
  do {
    previous = text;
    text = stripRemainingTagPass(text);
  } while (text !== previous);

  return text.replace(/\s+/g, ' ').trim();
}

// Derives a secondary/companion link from an item's URL using the source's companionLink rule
function getCompanionLink(
  link: string,
  rule?: CompanionLinkRule
): { label: string; url: string } | undefined {
  if (!rule?.template) return undefined;

  let url = rule.template;
  if (rule.pattern) {
    let regex: RegExp;
    try {
      regex = new RegExp(rule.pattern, 'i');
    } catch {
      return undefined;
    }
    const match = link.match(regex);
    if (!match) return undefined;
    url = url.replace(/\$(\d+)/g, (_, idx) => match[Number(idx)] ?? '');
  }

  url = url.replace(/\{url\}/g, encodeURIComponent(link));
  if (!/^https?:\/\//i.test(url)) return undefined;

  const label = (rule.label || 'COMPANION').trim().toUpperCase().replace(/\s+/g, '_');
  return { label, url };
}

// Parses an XML string into FeedItem array (supports RSS 2.0 and Atom 1.0)
export function parseXmlFeed(xml: string, source: FeedSource, limit = 5): FeedItem[] {
  const items: FeedItem[] = [];
  const { tags: sourceTags, category: sourceCategory } = resolveSourceTags(source);

  // 1. Check for Atom 1.0 (<entry>)
  const isAtom = xml.includes('<entry');

  if (isAtom) {
    const entryMatches = xml.match(/<entry[\s>].*?<\/entry>/gs) || [];
    for (const entryXml of entryMatches.slice(0, limit)) {
      const titleMatch = entryXml.match(/<title[^>]*>(.*?)<\/title>/s);
      const title = titleMatch ? cleanText(titleMatch[1]) : 'Untitled';

      // Atom link can be <link href="..."/> or <link>...</link>
      let link = '';
      const hrefMatch = entryXml.match(/<link[^>]*href=["']([^"']+)["']/i);
      if (hrefMatch) {
        link = hrefMatch[1];
      } else {
        const textLinkMatch = entryXml.match(/<link[^>]*>(.*?)<\/link>/s);
        if (textLinkMatch) link = cleanText(textLinkMatch[1]);
      }

      // Date: <published> or <updated>
      const dateMatch = entryXml.match(/<(?:published|updated)[^>]*>(.*?)<\/(?:published|updated)>/s);
      const pubDate = dateMatch ? new Date(cleanText(dateMatch[1])) : new Date();

      // Snippet: <summary> or <content>
      const summaryMatch = entryXml.match(/<(?:summary|content)[^>]*>(.*?)<\/(?:summary|content)>/s);
      const snippet = summaryMatch ? cleanText(summaryMatch[1]).slice(0, 200) : '';

      if (link) {
        const companionLink = getCompanionLink(link, source.companionLink);
        items.push({
          title,
          link,
          pubDate: isNaN(pubDate.getTime()) ? new Date() : pubDate,
          sourceName: source.name,
          sourceCategory,
          sourceTags,
          snippet,
          ...(companionLink ? { companionLink } : {}),
        });
      }
    }
    return items;
  }

  // 2. RSS 2.0 / 1.0 (<item>)
  const itemMatches = xml.match(/<item[\s>].*?<\/item>/gs) || [];
  for (const itemXml of itemMatches.slice(0, limit)) {
    const titleMatch = itemXml.match(/<title[^>]*>(.*?)<\/title>/s);
    const title = titleMatch ? cleanText(titleMatch[1]) : 'Untitled';

    const linkMatch = itemXml.match(/<link[^>]*>(.*?)<\/link>/s);
    const link = linkMatch ? cleanText(linkMatch[1]) : '';

    const dateMatch = itemXml.match(/<(?:pubDate|dc:date)[^>]*>(.*?)<\/(?:pubDate|dc:date)>/s);
    const pubDate = dateMatch ? new Date(cleanText(dateMatch[1])) : new Date();

    const descMatch = itemXml.match(/<description[^>]*>(.*?)<\/description>/s);
    const snippet = descMatch ? cleanText(descMatch[1]).slice(0, 200) : '';

    if (link) {
      const companionLink = getCompanionLink(link, source.companionLink);
      items.push({
        title,
        link,
        pubDate: isNaN(pubDate.getTime()) ? new Date() : pubDate,
        sourceName: source.name,
        sourceCategory,
        sourceTags,
        snippet,
        ...(companionLink ? { companionLink } : {}),
      });
    }
  }

  return items;
}

// Fetches a single feed with timeout and error resilience
export async function fetchFeed(source: FeedSource, limit = 10, timeoutMs = 4000): Promise<FeedItem[]> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PaperTrail/1.0; +https://github.com)',
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml',
      },
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`[feed-fetcher] Failed to fetch ${source.name} (${res.status})`);
      return [];
    }

    const xml = await res.text();
    return parseXmlFeed(xml, source, limit);
  } catch (err) {
    console.warn(`[feed-fetcher] Error or timeout fetching ${source.name}: ${(err as Error).message}`);
    return [];
  }
}

// Fetches all feeds concurrently and returns them sorted by date
export async function aggregateAllFeeds(sources: FeedSource[], itemsPerFeed = 10): Promise<FeedItem[]> {
  const promises = sources.map((src) => fetchFeed(src, itemsPerFeed));
  const results = await Promise.allSettled(promises);

  const allItems: FeedItem[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') {
      allItems.push(...r.value);
    }
  }

  // Sort reverse-chronologically
  allItems.sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
  return allItems;
}
