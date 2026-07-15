// Sitemap parsing and diffing. XML is scanned with tag-level regular
// expressions rather than a parser: sitemap documents are flat and a
// dependency would dwarf the logic here. Tags are matched in lowercase, which
// is what the sitemap spec produces in practice.

export type SitemapEntry = {
  loc: string;
  lastmod: string | null;
};

export type ChangedEntry = {
  before: SitemapEntry;
  after: SitemapEntry;
};

export type SitemapDiff = {
  added: SitemapEntry[];
  removed: SitemapEntry[];
  changed: ChangedEntry[];
  unchanged: SitemapEntry[];
};

const BLOCK_RE = /<(url|sitemap)>([\s\S]*?)<\/\1>/gi;

export function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_whole, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&");
}

function tagValue(block: string, tag: string): string | null {
  const open = block.indexOf(`<${tag}>`);
  if (open === -1) {
    return null;
  }
  const close = block.indexOf(`</${tag}>`, open);
  if (close === -1) {
    return null;
  }
  const raw = block.slice(open + tag.length + 2, close).trim();
  return raw.length > 0 ? decodeEntities(raw) : null;
}

export function extractEntries(xml: string): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  BLOCK_RE.lastIndex = 0;
  let match = BLOCK_RE.exec(xml);
  while (match !== null) {
    const block = match[2];
    const loc = tagValue(block, "loc");
    if (loc !== null) {
      entries.push({ loc, lastmod: tagValue(block, "lastmod") });
    }
    match = BLOCK_RE.exec(xml);
  }
  return entries;
}

// Cosmetic differences should not register as moves, so the key drops the
// fragment, lowercases the host and removes default ports and trailing slashes.
export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const url = new URL(trimmed);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (url.port === "80" || url.port === "443") {
      url.port = "";
    }
    const path = url.pathname.replace(/\/+$/, "");
    url.pathname = path.length > 0 ? path : "/";
    return url.toString();
  } catch {
    return trimmed;
  }
}

function indexByLoc(entries: SitemapEntry[]): Map<string, SitemapEntry> {
  const index = new Map<string, SitemapEntry>();
  for (const entry of entries) {
    const key = normalizeUrl(entry.loc);
    if (!index.has(key)) {
      index.set(key, entry);
    }
  }
  return index;
}

export function diffSitemaps(before: SitemapEntry[], after: SitemapEntry[]): SitemapDiff {
  const oldIndex = indexByLoc(before);
  const newIndex = indexByLoc(after);
  const diff: SitemapDiff = { added: [], removed: [], changed: [], unchanged: [] };

  for (const [key, entry] of newIndex) {
    const previous = oldIndex.get(key);
    if (previous === undefined) {
      diff.added.push(entry);
      continue;
    }
    if (entry.lastmod !== null && previous.lastmod !== entry.lastmod) {
      diff.changed.push({ before: previous, after: entry });
    } else {
      diff.unchanged.push(entry);
    }
  }

  for (const [key, entry] of oldIndex) {
    if (!newIndex.has(key)) {
      diff.removed.push(entry);
    }
  }

  diff.added.sort((a, b) => a.loc.localeCompare(b.loc));
  diff.removed.sort((a, b) => a.loc.localeCompare(b.loc));
  return diff;
}

export function hasChanges(diff: SitemapDiff): boolean {
  return diff.added.length > 0 || diff.removed.length > 0 || diff.changed.length > 0;
}

export function formatDiff(diff: SitemapDiff): string {
  const lines: string[] = [];
  for (const entry of diff.added) {
    lines.push(`+ ${entry.loc}`);
  }
  for (const entry of diff.removed) {
    lines.push(`- ${entry.loc}`);
  }
  for (const pair of diff.changed) {
    lines.push(`~ ${pair.after.loc} (${pair.before.lastmod} -> ${pair.after.lastmod})`);
  }
  return lines.join("\n");
}
