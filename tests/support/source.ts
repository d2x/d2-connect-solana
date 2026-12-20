import { dirname, join } from "node:path";
import { listFiles, read, ROOT } from "./files";

export type SourceSet = { files: ReadonlySet<string>; read: (file: string) => string };

type ImportEntry = { specifier: string; names: readonly string[] | "*" };

export type ImportTarget = ImportEntry & { target: string | null };

export const ENTRY_FILES = { core: "src/core/index.ts", react: "src/react/index.ts" };

const CLAUSE = /^(?:import|export)\s+(?:type\s+)?([^"';]*?)\s*from\s*["']([^"']+)["']/gm;
const BARE = /^import\s*["']([^"']+)["']/gm;

export function isTestFile(file: string): boolean {
  return /\.test\.tsx?$/.test(file);
}

export function loadSources(): SourceSet {
  const files = listFiles(join(ROOT, "src"), [])
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".d.ts"))
    .map((file) => `src/${file}`);
  return { files: new Set(files), read };
}

function namesOf(clause: string): readonly string[] | "*" {
  if (clause.includes("*")) {
    return "*";
  }
  const open = clause.indexOf("{");
  const braced = open === -1 ? "" : clause.slice(open + 1, clause.indexOf("}"));
  const names = braced
    .split(",")
    .map((item) => item.trim().replace(/^type\s+/, ""))
    .map((item) => item.split(/\s+as\s+/)[0] ?? "")
    .filter(Boolean);
  const head = (open === -1 ? clause : clause.slice(0, open)).replace(/,/g, "").trim();
  return head ? ["default", ...names] : names;
}

export function importsOf(text: string): ImportEntry[] {
  const named = [...text.matchAll(CLAUSE)].map((match) => ({
    specifier: match[2] ?? "",
    names: namesOf(match[1] ?? ""),
  }));
  const bare = [...text.matchAll(BARE)].map((match) => ({ specifier: match[1] ?? "", names: [] }));
  return [...named, ...bare];
}

export function resolveImport(
  from: string,
  specifier: string,
  files: ReadonlySet<string>,
): string | null {
  const base = join(dirname(from), specifier);
  const stem = base.replace(/\.js$/, "");
  return [`${stem}.ts`, `${stem}.tsx`, `${base}/index.ts`].find((path) => files.has(path)) ?? null;
}

export function importTargets(file: string, sources: SourceSet): ImportTarget[] {
  return importsOf(sources.read(file)).map((entry) => ({
    ...entry,
    target: entry.specifier.startsWith(".")
      ? resolveImport(file, entry.specifier, sources.files)
      : null,
  }));
}
