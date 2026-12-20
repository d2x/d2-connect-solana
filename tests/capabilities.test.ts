import { describe, expect, it } from "vitest";
import { capabilityViolations } from "./support/capabilities";
import { read } from "./support/files";
import { loadSources } from "./support/source";

describe("capability checker", () => {
  it("finds each forbidden capability", () => {
    const samples = [
      'eval("1")',
      'new Function("1")',
      'await import("x")',
      'fetch("x")',
      "new XMLHttpRequest()",
      "new WebSocket(u)",
      "localStorage.getItem(k)",
      "sessionStorage",
      "indexedDB.open(n)",
      "document.cookie",
      "navigator.sendBeacon(u)",
      "window.solana.connect()",
      "const phantom = 1",
    ];
    for (const sample of samples) {
      expect(capabilityViolations(sample)).not.toEqual([]);
    }
  });

  it("accepts ordinary code and the standard feature names", () => {
    expect(capabilityViolations('const f = "solana:signMessage";')).toEqual([]);
  });
});

describe("source tree", () => {
  it("uses none of the forbidden capabilities", () => {
    const found = [...loadSources().files].flatMap((file) =>
      capabilityViolations(read(file)).map((name) => `${file}: ${name}`),
    );
    expect(found).toEqual([]);
  });
});
