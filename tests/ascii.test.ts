import { describe, expect, it } from "vitest";
import { handWritten, read } from "./support/files";

const NON_ASCII = /[^ -~\t\r\n]/;

describe("ascii only", () => {
  it("detects a non-ascii character", () => {
    expect(NON_ASCII.test("caf\u00e9")).toBe(true);
    expect(NON_ASCII.test("plain text\n")).toBe(false);
  });

  it("has no non-ascii characters in any hand-written file", () => {
    const offenders = handWritten().filter((file) => NON_ASCII.test(read(file)));
    expect(offenders).toEqual([]);
  });
});
