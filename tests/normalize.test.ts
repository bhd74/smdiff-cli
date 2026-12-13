import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUrl } from "../src/sitemap.ts";

test("keeps query strings untouched", () => {
  assert.equal(normalizeUrl("https://site.test/search?q=log"), "https://site.test/search?q=log");
});

test("drops the fragment but keeps the path", () => {
  assert.equal(normalizeUrl("https://site.test/a/b#section-2"), "https://site.test/a/b");
});

test("collapses repeated trailing slashes on the root", () => {
  assert.equal(normalizeUrl("https://site.test///"), "https://site.test/");
});

test("leaves unparseable input alone", () => {
  assert.equal(normalizeUrl("/relative/path"), "/relative/path");
});
