import { describe, expect, it } from "vitest";
import { findComments, syntaxFor } from "./support/comments";
import { handWritten, read } from "./support/files";

describe("comment scanner", () => {
  it("finds comments in each syntax", () => {
    expect(findComments("const a = 1; // note", "c")).toEqual([1]);
    expect(findComments("a\n/* note */\nb", "c")).toEqual([2]);
    expect(findComments("key: value # note", "yaml")).toEqual([1]);
  });

  it("ignores comment markers inside strings", () => {
    expect(findComments('const a = "http://x" + `//y`;', "c")).toEqual([]);
    expect(findComments('key: "a # b"', "yaml")).toEqual([]);
  });

  it("allows reference directives", () => {
    expect(findComments('/// <reference types="x" />\nconst a = 1;', "c")).toEqual([]);
  });
});

describe("no comments in hand-written source and config", () => {
  const files = handWritten().filter((file) => syntaxFor(file) !== null);

  it("covers source, config and workflow files", () => {
    expect(files).toContain("package.json");
    expect(files).toContain("src/core/index.ts");
    expect(files).toContain("pnpm-workspace.yaml");
  });

  it.each(files)("%s has no comments", (file) => {
    const syntax = syntaxFor(file);
    if (!syntax) {
      return;
    }
    expect(findComments(read(file), syntax)).toEqual([]);
  });
});
