#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CompanionLinkRule, FeedSource } from '../src/lib/feed-parser.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FEEDS_FILE = path.resolve(__dirname, '../src/data/feeds.json');

export interface ParsedFeedIssue {
  url: string;
  name: string;
  tags: string[];
  category: string;
  description: string;
  companionLink?: CompanionLinkRule;
}

export interface ExtractedFeedMetadata {
  name: string;
  site: string;
  description: string;
}

export interface FeedEntry extends FeedSource {
  name: string;
  url: string;
  site: string;
  tags: string[];
  description?: string;
}

// Helper to decode basic XML entities & strip tags
export function cleanText(raw?: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  text = text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '-');

  text = text.replace(/<[^>]+>/g, '');

  text = text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

// Slugify string for branch and identifier
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);
}

// Parses GitHub issue body and title for feed submissions
export function parseFeedIssueBody(body = '', title = ''): ParsedFeedIssue {
  const urlMatch = body.match(/###\s*(?:Feed\s*)?URL\s*\n+([^\n#]+)/i);
  const nameMatch = body.match(/###\s*.*?Name\s*\n+([^\n#]+)/i);
  const tagMatch = body.match(/###\s*(?:Tags|Category)\s*\n+([^\n#]+)/i);
  const descMatch = body.match(/###\s*Description\s*\n+([\s\S]*?)(?:###|$)/i);
  const compLabelMatch = body.match(/###\s*Secondary\s*Link\s*Label\s*\n+([^\n#]+)/i);
  const compPatternMatch = body.match(/###\s*Secondary\s*Link\s*Match\s*Pattern[^\n]*\n+([^\n#]+)/i);
  const compTemplateMatch = body.match(/###\s*Secondary\s*Link\s*URL\s*Template\s*\n+([^\n#]+)/i);

  let url = urlMatch ? urlMatch[1].trim() : '';
  let name = nameMatch ? nameMatch[1].trim() : '';
  let tagString = tagMatch ? tagMatch[1].trim() : 'blogs';
  let description = descMatch ? descMatch[1].trim() : '';
  let compLabel = compLabelMatch ? compLabelMatch[1].trim() : '';
  let compPattern = compPatternMatch ? compPatternMatch[1].trim() : '';
  let compTemplate = compTemplateMatch ? compTemplateMatch[1].trim() : '';

  if (!url || url.toLowerCase() === '_no response_') {
    const rawMatch = (body + ' ' + title).match(/https?:\/\/[^\s)"]+/);
    url = rawMatch ? rawMatch[0].trim() : '';
  }

  url = url.replace(/^[<(\[]+|[>)\]]+$/g, '').trim();

  if (name.toLowerCase() === '_no response_') name = '';
  if (tagString.toLowerCase() === '_no response_') tagString = 'blogs';
  if (description.toLowerCase() === '_no response_') description = '';
  if (compLabel.toLowerCase() === '_no response_') compLabel = '';
  if (compPattern.toLowerCase() === '_no response_') compPattern = '';
  if (compTemplate.toLowerCase() === '_no response_') compTemplate = '';

  const tags = tagString
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const finalTags = tags.length > 0 ? tags : ['blogs'];

  const companionLink = compTemplate
    ? {
        label: (compLabel || 'COMPANION').toUpperCase().replace(/\s+/g, '_'),
        ...(compPattern ? { pattern: compPattern } : {}),
        template: compTemplate,
      }
    : undefined;

  return {
    url,
    name,
    tags: finalTags,
    category: finalTags.join(', '),
    description,
    ...(companionLink ? { companionLink } : {}),
  };
}

// Extracts feed title, site, and description from raw RSS/Atom XML
export function extractFeedMetadata(xml: string, feedUrl: string): ExtractedFeedMetadata {
  const isAtom = xml.includes('<feed') || xml.includes('<entry');
  let name = '';
  let site = '';
  let description = '';

  if (isAtom) {
    const titleMatch =
      xml.match(/<feed[^>]*>[\s\S]*?<title[^>]*>(.*?)<\/title>/i) ||
      xml.match(/<title[^>]*>(.*?)<\/title>/i);
    name = titleMatch ? cleanText(titleMatch[1]) : '';

    const altLinkMatch =
      xml.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) ||
      xml.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["']/i) ||
      xml.match(/<link[^>]*href=["']([^"']+)["']/i);
    site = altLinkMatch ? altLinkMatch[1] : '';

    const subMatch = xml.match(/<subtitle[^>]*>(.*?)<\/subtitle>/i);
    description = subMatch ? cleanText(subMatch[1]) : '';
  } else {
    // RSS
    const channelMatch = xml.match(/<channel[\s>]([\s\S]*?)(?:<item[\s>]|<\/channel>)/i);
    const channelXml = channelMatch ? channelMatch[1] : xml;

    const titleMatch = channelXml.match(/<title[^>]*>(.*?)<\/title>/i);
    name = titleMatch ? cleanText(titleMatch[1]) : '';

    const linkMatch = channelXml.match(/<link[^>]*>(.*?)<\/link>/i);
    site = linkMatch ? cleanText(linkMatch[1]) : '';

    const descMatch = channelXml.match(/<description[^>]*>(.*?)<\/description>/i);
    description = descMatch ? cleanText(descMatch[1]) : '';
  }

  if (!site) {
    try {
      const parsedUrl = new URL(feedUrl);
      site = `${parsedUrl.protocol}//${parsedUrl.hostname}`;
    } catch {
      site = feedUrl;
    }
  }

  return { name, site, description };
}

// Fetches and verifies feed XML
export async function fetchAndVerifyFeed(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PaperTrail/1.0; +https://github.com)',
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: Failed to fetch feed.`);
    }

    const xml = await res.text();
    if (!xml.includes('<rss') && !xml.includes('<feed') && !xml.includes('<xml') && !xml.includes('<channel')) {
      throw new Error('URL does not return valid RSS or Atom XML.');
    }

    return xml;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// CLI entrypoint
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fromIssue = args.includes('--from-issue');
  const isTest = args.includes('--test') || args.includes('--dry-run');

  if (!fromIssue && (args.length === 0 || args.includes('--help') || args.includes('-h'))) {
    console.log(`
[+] Usage:
    node scripts/add-feed.ts <url> [category] [name] [description]
    node scripts/add-feed.ts --from-issue

[+] Examples:
    node scripts/add-feed.ts "https://wornandwound.com/feed/" "watches"
    node scripts/add-feed.ts "https://danluu.com/atom.xml" "hardware"

[+] Options:
    --dry-run, --test    Verify feed and show preview without modifying src/data/feeds.json
    --from-issue         Parse feed parameters from ISSUE_BODY / ISSUE_TITLE env variables
`);
    process.exit(0);
  }

  const filteredArgs = args.filter((a) => !a.startsWith('--'));

  let inputUrl = '';
  let inputTags = ['blogs'];
  let inputName = '';
  let inputDesc = '';
  let inputCompanionLink: CompanionLinkRule | undefined = undefined;

  if (fromIssue) {
    const parsed = parseFeedIssueBody(process.env.ISSUE_BODY || '', process.env.ISSUE_TITLE || '');
    inputUrl = parsed.url;
    inputTags = parsed.tags;
    inputName = parsed.name;
    inputDesc = parsed.description;
    inputCompanionLink = parsed.companionLink;
  } else {
    inputUrl = filteredArgs[0] ?? '';
    inputTags = filteredArgs[1]
      ? filteredArgs[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
      : ['blogs'];
    inputName = filteredArgs[2] ?? '';
    inputDesc = filteredArgs[3] ?? '';
  }

  if (!inputUrl) {
    console.error('[!] Error: No Feed URL provided.');
    process.exit(1);
  }

  try {
    new URL(inputUrl);
  } catch {
    console.error(`[!] Error: Invalid Feed URL provided: "${inputUrl}"`);
    process.exit(1);
  }

  // Check if feeds file exists
  let currentFeeds: FeedSource[] = [];
  try {
    currentFeeds = JSON.parse(fs.readFileSync(FEEDS_FILE, 'utf8')) as FeedSource[];
  } catch {
    currentFeeds = [];
  }

  // Duplicate check
  const existing = currentFeeds.find(
    (f) => f.url.toLowerCase() === inputUrl.toLowerCase()
  );
  if (existing) {
    console.error(`[!] Error: Feed is already registered: "${existing.name}" (${existing.url})`);
    process.exit(1);
  }

  console.log(`[*] Validating and fetching feed: ${inputUrl}...`);
  let xml = '';
  try {
    xml = await fetchAndVerifyFeed(inputUrl);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[!] Failed to verify feed: ${message}`);
    process.exit(1);
  }

  const extracted = extractFeedMetadata(xml, inputUrl);
  const finalName = inputName || extracted.name || new URL(inputUrl).hostname;
  const finalSite = extracted.site || `${new URL(inputUrl).protocol}//${new URL(inputUrl).hostname}`;
  const finalDesc = inputDesc || extracted.description || `Followed feed from ${finalName}.`;
  const slug = slugify(finalName) || 'feed';

  if (inputCompanionLink?.pattern) {
    try {
      new RegExp(inputCompanionLink.pattern, 'i');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[!] Error: Invalid Secondary Link Match Pattern regex: ${message}`);
      process.exit(1);
    }
  }

  const newFeedEntry: FeedEntry = {
    name: finalName,
    url: inputUrl,
    site: finalSite,
    tags: inputTags,
    ...(finalDesc ? { description: finalDesc } : {}),
    ...(inputCompanionLink ? { companionLink: inputCompanionLink } : {}),
  };

  if (isTest) {
    console.log(`[+] SUCCESS (DRY-RUN / TEST): Verified feed successfully.`);
    console.log(JSON.stringify(newFeedEntry, null, 2));
    process.exit(0);
  }

  currentFeeds.push(newFeedEntry);
  fs.writeFileSync(FEEDS_FILE, JSON.stringify(currentFeeds, null, 2) + '\n', 'utf8');

  console.log(`[+] SUCCESS: Added new feed source!`);
  console.log(`    Name: ${finalName}`);
  console.log(`    URL: ${inputUrl}`);
  console.log(`    Site: ${finalSite}`);
  console.log(`    Tags: [${inputTags.join(', ')}]`);

  if (fromIssue) {
    const companionPreview = inputCompanionLink
      ? `\n- **Secondary Link**: \`[${inputCompanionLink.label} →]\` → \`${inputCompanionLink.template}\`${inputCompanionLink.pattern ? ` (pattern: \`${inputCompanionLink.pattern}\`)` : ''}`
      : '';
    const prBody = `Closes #${process.env.ISSUE_NUMBER || ''}

### Feed Source Preview
- **Name**: ${finalName}
- **Feed URL**: ${inputUrl}
- **Website**: ${finalSite}
- **Tags**: \`${inputTags.join(', ')}\`
- **Description**: ${finalDesc}${companionPreview}

*Generated from issue #${process.env.ISSUE_NUMBER || ''}. Merge to add to /radar.*
`;
    fs.writeFileSync('/tmp/pr-body.txt', prBody, 'utf8');
  }

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `slug=${slug}\n`);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `name=${finalName.replace(/[\r\n]+/g, ' ')}\n`);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `url=${inputUrl}\n`);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `tags=${inputTags.join(', ')}\n`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
