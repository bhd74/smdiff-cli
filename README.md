# smdiff-cli

Diff two sitemap.xml files and list the URLs that were added or removed between crawls.

## Quick start

```
node --experimental-strip-types src/cli.ts old.xml new.xml
```

Sample run against two snapshots of the same site:

```
$ node --experimental-strip-types src/cli.ts old.xml new.xml
+ https://site.test/blog/2024-retro
- https://site.test/pricing-v1
~ https://site.test/docs/start (2024-02-11 -> 2024-03-04)
added 1, removed 1, changed 1
```

Exit code is 1 when anything moved, so the command slots into a cron job or a CI step without glue.

## How it works

`src/sitemap.ts` scans for `<url>` and `<sitemap>` blocks, pulls the first `<loc>` and `<lastmod>` from each, and decodes the XML entities that appear in query strings. Both sides are indexed by a normalised URL — fragment dropped, host lowercased, default port and trailing slash removed — so cosmetic edits do not read as moves.

A URL counts as changed when it survives the diff and its `<lastmod>` differs. Entries without `<lastmod>` are treated as unchanged.

## Options

| flag | meaning |
| --- | --- |
| `--json` | machine readable diff on stdout |
| `--check` | HEAD request every added URL, print the status |
| `--quiet` | drop the per-URL listing, keep the summary |
| `-h`, `--help` | usage text |

`--check` uses the global `fetch` in Node 22, four requests at a time with a five second timeout each.

## Output formats

Plain text prints one line per URL: `+` added, `-` removed, `~` changed with both timestamps. `--json` emits:

```json
{
  "before": "old.xml",
  "after": "new.xml",
  "added": ["https://site.test/blog/2024-retro"],
  "removed": ["https://site.test/pricing-v1"],
  "changed": [{ "loc": "https://site.test/docs/start", "before": "2024-02-11", "after": "2024-03-04" }]
}
```

## Exit codes

- `0` no differences
- `1` differences found
- `2` bad arguments or unreadable file

## Development

```
node --experimental-strip-types --test tests/*.test.ts
```

Only Node built-ins are used, so there is no install step and no lockfile.

## Limits

Sitemap indexes are listed but not followed; nested sitemaps have to be diffed on their own. Gzipped `.xml.gz` input is not handled.
