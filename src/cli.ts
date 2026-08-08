#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { diffSitemaps, extractEntries, formatDiff, hasChanges } from "./sitemap.ts";
import { probeUrls } from "./verify.ts";

export class UsageError extends Error {}

type Options = {
  before: string;
  after: string;
  json: boolean;
  check: boolean;
  quiet: boolean;
};

const USAGE = `usage: smdiff <old.xml> <new.xml> [--json] [--check] [--quiet]

  --json    print the diff as JSON
  --check   send a HEAD request to every added URL
  --quiet   drop the per-URL listing, keep the summary
`;

export function parseArgs(argv: string[]): Options {
  const positional: string[] = [];
  const options: Options = { before: "", after: "", json: false, check: false, quiet: false };
  for (const arg of argv) {
    if (arg === "--json") {
      options.json = true;
    } else if (arg === "--check") {
      options.check = true;
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else if (arg === "-h" || arg === "--help") {
      throw new UsageError("help");
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 2) {
    throw new UsageError("expected two sitemap files");
  }
  options.before = positional[0];
  options.after = positional[1];
  return options;
}

async function loadEntries(path: string) {
  const xml = await readFile(path, "utf8");
  return extractEntries(xml);
}

export async function run(argv: string[]): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError && error.message === "help") {
      process.stdout.write(USAGE);
      return 0;
    }
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`smdiff: ${message}\n\n${USAGE}`);
    return 2;
  }

  const before = await loadEntries(options.before);
  const after = await loadEntries(options.after);
  const diff = diffSitemaps(before, after);

  if (options.json) {
    const payload = {
      before: basename(options.before),
      after: basename(options.after),
      added: diff.added.map((entry) => entry.loc),
      removed: diff.removed.map((entry) => entry.loc),
      changed: diff.changed.map((pair) => ({
        loc: pair.after.loc,
        before: pair.before.lastmod,
        after: pair.after.lastmod,
      })),
    };
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else if (!options.quiet) {
    const listing = formatDiff(diff);
    if (listing.length > 0) {
      process.stdout.write(`${listing}\n`);
    }
  }

  if (options.check && diff.added.length > 0) {
    const probes = await probeUrls(diff.added.map((entry) => entry.loc));
    for (const probe of probes) {
      const status = probe.status === null ? "error" : String(probe.status);
      process.stdout.write(`? ${probe.loc} ${status}\n`);
    }
  }

  if (!options.json) {
    process.stdout.write(
      `added ${diff.added.length}, removed ${diff.removed.length}, changed ${diff.changed.length}\n`,
    );
  }

  return hasChanges(diff) ? 1 : 0;
}

const entryScript = process.argv[1];
if (entryScript !== undefined && import.meta.url === pathToFileURL(entryScript).href) {
  run(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`smdiff: ${message}\n`);
      process.exitCode = 2;
    });
}
