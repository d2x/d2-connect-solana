import { describe, expect, it } from "vitest";
import { directionViolations, findCycle, importGraph } from "./support/graph";
import { importsOf, loadSources, type SourceSet } from "./support/source";

function sourcesOf(contents: Record<string, string>): SourceSet {
  return { files: new Set(Object.keys(contents)), read: (file) => contents[file] ?? "" };
}

describe("import reader", () => {
  it("reads named, default, namespace, type and bare imports", () => {
    const text = [
      'import { a, type B, c as d } from "./x.js";',
      'import def from "./y.js";',
      'import * as ns from "./z.js";',
      'import "./side.js";',
      'export type { T } from "./t.js";',
    ].join("\n");
    expect(importsOf(text)).toEqual([
      { specifier: "./x.js", names: ["a", "B", "c"] },
      { specifier: "./y.js", names: ["default"] },
      { specifier: "./z.js", names: "*" },
      { specifier: "./t.js", names: ["T"] },
      { specifier: "./side.js", names: [] },
    ]);
  });
});

describe("cycle finder", () => {
  it("finds a cycle", () => {
    const graph = new Map([
      ["a", ["b"]],
      ["b", ["c"]],
      ["c", ["a"]],
    ]);
    expect(findCycle(graph)).toEqual(["a", "b", "c", "a"]);
  });

  it("accepts a diamond", () => {
    const graph = new Map([
      ["a", ["b", "c"]],
      ["b", ["d"]],
      ["c", ["d"]],
      ["d", []],
    ]);
    expect(findCycle(graph)).toBeNull();
  });
});

describe("direction checker", () => {
  const sources = sourcesOf({
    "src/core/a.ts":
      'import { r } from "../react/r.js";\nimport "react";\nimport "./missing.js";\n',
    "src/react/r.ts": 'import "react";\nimport "../core/a.js";\nimport "left-pad";\n',
  });

  it("rejects core importing react, packages and missing files", () => {
    expect(directionViolations("src/core/a.ts", sources)).toHaveLength(3);
  });

  it("lets react import core and react only", () => {
    expect(directionViolations("src/react/r.ts", sources)).toHaveLength(1);
  });
});

describe("this source tree", () => {
  const sources = loadSources();

  it("keeps imports pointing from react to core and never from core to react", () => {
    const found = [...sources.files].flatMap((file) => directionViolations(file, sources));
    expect(found).toEqual([]);
  });

  it("has no import cycle", () => {
    expect(findCycle(importGraph(sources))).toBeNull();
  });
});
