import { describe, expect, it } from "vitest";
import snapshot from "../api.snapshot.json";
import { exportKinds } from "./support/exports";
import { ENTRY_FILES, loadSources, type SourceSet } from "./support/source";
import { unusedExports } from "./support/usage";

function sourcesOf(contents: Record<string, string>): SourceSet {
  return { files: new Set(Object.keys(contents)), read: (file) => contents[file] ?? "" };
}

describe("dead export checker", () => {
  it("reports an export nothing imports", () => {
    const sources = sourcesOf({
      "src/core/index.ts": 'export { used } from "./a.js";\n',
      "src/core/a.ts": "export const used = 1;\nexport const unused = 2;\n",
    });
    expect(unusedExports(sources)).toEqual(["src/core/a.ts: unused"]);
  });

  it("does not count a test file as a user", () => {
    const sources = sourcesOf({
      "src/core/index.ts": "export {};\n",
      "src/core/a.ts": "export const onlyTested = 1;\n",
      "src/core/a.test.ts": 'import { onlyTested } from "./a.js";\n',
    });
    expect(unusedExports(sources)).toEqual(["src/core/a.ts: onlyTested"]);
  });
});

describe("no dead exports", () => {
  const sources = loadSources();

  it("every name exported from a non-entry file is imported by another file", () => {
    expect(unusedExports(sources)).toEqual([]);
  });

  it("every name exported from an entry file is in the snapshot", () => {
    const documented = { core: Object.keys(snapshot.core), react: Object.keys(snapshot.react) };
    const undocumented = Object.entries(ENTRY_FILES).flatMap(([name, file]) =>
      Object.keys(exportKinds(file, sources)).filter(
        (exported) => !documented[name === "core" ? "core" : "react"].includes(exported),
      ),
    );
    expect(undocumented).toEqual([]);
  });
});
