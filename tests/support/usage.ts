import { exportKinds } from "./exports";
import { ENTRY_FILES, importTargets, isTestFile, type SourceSet } from "./source";

type Use = { target: string; names: readonly string[] | "*" };

function usesIn(file: string, sources: SourceSet): Use[] {
  return importTargets(file, sources).flatMap((entry) =>
    entry.target && entry.target !== file ? [{ target: entry.target, names: entry.names }] : [],
  );
}

export function unusedExports(sources: SourceSet): string[] {
  const code = [...sources.files].filter((file) => !isTestFile(file));
  const uses = code.flatMap((file) => usesIn(file, sources));
  const entries: string[] = Object.values(ENTRY_FILES);
  const isUsed = (file: string, name: string): boolean =>
    uses.some((use) => use.target === file && (use.names === "*" || use.names.includes(name)));
  return code
    .filter((file) => !entries.includes(file))
    .flatMap((file) =>
      Object.keys(exportKinds(file, sources))
        .filter((name) => !isUsed(file, name))
        .map((name) => `${file}: ${name}`),
    );
}
