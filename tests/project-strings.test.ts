import { describe, expect, it } from "vitest";
import { handWritten, read } from "./support/files";

const BASE58 = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;

describe("address-like strings", () => {
  it("detects an address-like string", () => {
    expect(BASE58.test("1".repeat(40))).toBe(true);
    expect(BASE58.test("connect a wallet")).toBe(false);
  });

  it("appear nowhere in src, tests or docs", () => {
    const files = handWritten().filter(
      (file) => /^(src|tests)\//.test(file) || /^[A-Z]+\.md$/.test(file),
    );
    expect(files.length).toBeGreaterThan(5);
    expect(files.filter((file) => BASE58.test(read(file)))).toEqual([]);
  });
});
