import { afterAll, beforeAll, describe, expect, it } from "vitest";
import budget from "../size-budget.json";
import { coreJavaScript, emitBuild, gzipBytes, removeBuild } from "./support/build";

describe("size budget", () => {
  let out = "";

  beforeAll(() => {
    out = emitBuild();
  });

  afterAll(() => {
    removeBuild(out);
  });

  it("measures compressed size", () => {
    const noisy = Array.from({ length: 3000 }, (_, index) =>
      Math.imul(index + 1, 2654435761).toString(36),
    ).join("");
    expect(gzipBytes(noisy)).toBeGreaterThan(budget.core_gzip_max_bytes);
    expect(gzipBytes("")).toBeLessThan(budget.core_gzip_max_bytes);
  });

  it("keeps the built core within the budget", () => {
    expect(gzipBytes(coreJavaScript(out))).toBeLessThanOrEqual(budget.core_gzip_max_bytes);
  });
});
