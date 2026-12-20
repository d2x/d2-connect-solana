import { describe, expect, it } from "vitest";
import snapshot from "../api.snapshot.json";
import { exportKinds } from "./support/exports";
import { ENTRY_FILES, loadSources, type SourceSet } from "./support/source";

function sourcesOf(contents: Record<string, string>): SourceSet {
  return { files: new Set(Object.keys(contents)), read: (file) => contents[file] ?? "" };
}

describe("export reader", () => {
  const sources = sourcesOf({
    "src/core/index.ts":
      'export { a, type B as C } from "./a.js";\nexport * from "./b.js";\nexport {};\n',
    "src/core/a.ts": "export function a(): void {}\nexport interface B {}\n",
    "src/core/b.ts": "export const b = 1;\nexport default 2;\n",
  });

  it("lists names with their kinds through re-exports", () => {
    expect(exportKinds("src/core/index.ts", sources)).toEqual({
      a: "function",
      C: "interface",
      b: "const",
    });
  });

  it("lists default exports", () => {
    expect(exportKinds("src/core/b.ts", sources)).toEqual({ b: "const", default: "default" });
  });
});

describe("public interface snapshot", () => {
  const sources = loadSources();

  it.each(Object.entries(ENTRY_FILES))("%s entry matches api.snapshot.json", (name, file) => {
    const recorded: Record<string, string> = name === "core" ? snapshot.core : snapshot.react;
    expect(exportKinds(file, sources)).toEqual(recorded);
  });
});
