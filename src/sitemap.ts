// Sitemap parsing. XML is scanned with tag-level regular expressions rather
// than a parser: sitemap documents are flat and a dependency would dwarf the
// logic here. Tags are matched in lowercase, which is what the sitemap spec
// produces in practice.

export type SitemapEntry = {
  loc: string;
  lastmod: string | null;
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
