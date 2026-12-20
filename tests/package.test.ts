import { describe, expect, it } from "vitest";
import { read } from "./support/files";
import { packageViolations, workspaceViolations } from "./support/package";

const GOOD = {
  peerDependencies: { react: ">=18" },
  peerDependenciesMeta: { react: { optional: true } },
  devDependencies: { vitest: "5.1.2" },
  scripts: { test: "vitest run" },
  exports: { ".": {}, "./react": {} },
};

describe("package checker", () => {
  it("accepts a conforming package", () => {
    expect(packageViolations(GOOD)).toEqual([]);
  });

  it("rejects dependencies, extra peers, install scripts and loose pins", () => {
    const bad = {
      ...GOOD,
      dependencies: { left: "1.0.0" },
      peerDependencies: { react: ">=18", other: "1.0.0" },
      devDependencies: { vitest: "^5.1.2" },
      scripts: { postinstall: "x" },
    };
    expect(packageViolations(bad)).toHaveLength(4);
  });

  it("rejects a weakened release age", () => {
    expect(workspaceViolations("minimumReleaseAge: 100\n")).toHaveLength(1);
    expect(
      workspaceViolations("minimumReleaseAge: 30240\nminimumReleaseAgeExclude:\n  - x\n"),
    ).toHaveLength(1);
  });
});

describe("this package", () => {
  it("has no dependencies, only an optional react peer, no install scripts and exact pins", () => {
    expect(packageViolations(JSON.parse(read("package.json")))).toEqual([]);
  });

  it("keeps the release age rule with no exclusions", () => {
    expect(workspaceViolations(read("pnpm-workspace.yaml"))).toEqual([]);
  });
});
