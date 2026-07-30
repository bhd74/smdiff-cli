import test from "node:test";
import assert from "node:assert/strict";
import {
  diffSitemaps,
  extractEntries,
  formatDiff,
  hasChanges,
  normalizeUrl,
} from "../src/sitemap.ts";

const OLD_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://site.test/a</loc><lastmod>2024-01-02</lastmod></url>
  <url><loc>https://site.test/docs/start</loc><lastmod>2024-02-11</lastmod></url>
  <url><loc>https://site.test/pricing-v1</loc></url>
</urlset>`;

const NEW_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://site.test/a/</loc><lastmod>2024-01-02</lastmod></url>
  <url><loc>https://site.test/docs/start</loc><lastmod>2024-03-04</lastmod></url>
  <url><loc>https://site.test/blog/2024-retro?ref=rss&amp;utm=feed</loc></url>
</urlset>`;

test("extracts loc and lastmod pairs", () => {
  const entries = extractEntries(OLD_XML);
  assert.equal(entries.length, 3);
  assert.deepEqual(entries[1], { loc: "https://site.test/docs/start", lastmod: "2024-02-11" });
  assert.equal(entries[2].lastmod, null);
});

test("decodes xml entities in query strings", () => {
  const entries = extractEntries(NEW_XML);
  assert.equal(entries[2].loc, "https://site.test/blog/2024-retro?ref=rss&utm=feed");
});

test("normalises fragments, ports and trailing slashes", () => {
  assert.equal(normalizeUrl("https://site.test/a/#top"), "https://site.test/a");
  assert.equal(normalizeUrl("https://SITE.test:443/a/"), "https://site.test/a");
  assert.equal(normalizeUrl("https://site.test"), "https://site.test/");
});

test("classifies added, removed and changed urls", () => {
  const diff = diffSitemaps(extractEntries(OLD_XML), extractEntries(NEW_XML));
  assert.deepEqual(
    diff.added.map((entry) => entry.loc),
    ["https://site.test/blog/2024-retro?ref=rss&utm=feed"],
  );
  assert.deepEqual(diff.removed.map((entry) => entry.loc), ["https://site.test/pricing-v1"]);
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].after.lastmod, "2024-03-04");
  assert.equal(diff.unchanged.length, 1);
});

test("formats a plain text listing", () => {
  const diff = diffSitemaps(extractEntries(OLD_XML), extractEntries(NEW_XML));
  const text = formatDiff(diff);
  assert.match(text, /^\+ https:\/\/site\.test\/blog/m);
  assert.match(text, /^- https:\/\/site\.test\/pricing-v1/m);
  assert.match(text, /^~ https:\/\/site\.test\/docs\/start \(2024-02-11 -> 2024-03-04\)$/m);
});

test("identical snapshots report no changes", () => {
  const diff = diffSitemaps(extractEntries(OLD_XML), extractEntries(OLD_XML));
  assert.equal(hasChanges(diff), false);
  assert.equal(formatDiff(diff), "");
});
