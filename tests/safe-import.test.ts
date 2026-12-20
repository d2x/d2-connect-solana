import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emitBuild, removeBuild } from "./support/build";
import { ROOT } from "./support/files";

describe("importing without a page", () => {
  let out = "";

  beforeAll(() => {
    out = emitBuild();
  });

  afterAll(() => {
    removeBuild(out);
  });

  it("has no window in this environment", () => {
    expect(typeof window).toBe("undefined");
  });

  it("imports the source entry files", async () => {
    await expect(import("../src/core/index.js")).resolves.toBeDefined();
    await expect(import("../src/react/index.js")).resolves.toBeDefined();
  });

  it("imports the built entry files in plain node", () => {
    const urls = ["core", "react"].map((name) => pathToFileURL(join(out, name, "index.js")).href);
    const script = `if (typeof window !== "undefined") throw new Error("window"); ${urls
      .map((url) => `await import(${JSON.stringify(url)});`)
      .join(" ")}`;
    expect(() =>
      execFileSync("node", ["--input-type=module", "-e", script], { cwd: ROOT, encoding: "utf8" }),
    ).not.toThrow();
  });
});
